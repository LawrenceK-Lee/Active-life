import { useState, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, ScrollView, View } from 'react-native';

import {
  MEAL_TYPES,
  useDebouncedValue,
  usePartner,
  useProfile,
  useRecipes,
  useSession,
  useTags,
  type MealType,
  type OwnerFilter,
} from '@/data';
import { useTheme } from '@/theme';

import { Card } from '../Card';
import { Chip } from '../Chip';
import { Input } from '../Input';
import { Text } from '../Text';
import { RecipeCard } from './RecipeCard';
import { SegmentedControl } from './SegmentedControl';

const OWNER_SEGMENTS = [
  { key: 'mine', label: 'Mine' },
  { key: 'partner', label: 'Partner' },
  { key: 'both', label: 'Both' },
] as const;

const MEAL_LABEL: Record<MealType, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snack',
};

function toggle<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

export interface RecipeBrowserProps {
  onOpen: (id: string) => void;
  /** Bottom padding so the last card clears a floating button. */
  bottomInset?: number;
  /** Meal-type chips selected when the browser mounts (e.g. from a planner hint). */
  initialMealTypes?: readonly MealType[];
}

/** Recipes segment of the Eat tab: search, filter chips and the card list. */
export function RecipeBrowser({
  onOpen,
  bottomInset = 0,
  initialMealTypes = [],
}: RecipeBrowserProps) {
  const { colors } = useTheme();
  const { session } = useSession();
  const uid = session?.user.id;
  const { data: profile } = useProfile();
  const { data: partner } = usePartner();
  const tagsQuery = useTags();

  const [search, setSearch] = useState('');
  const [mealTypes, setMealTypes] = useState<MealType[]>(() => [...initialMealTypes]);
  const [tags, setTags] = useState<string[]>([]);
  const [owner, setOwner] = useState<OwnerFilter>('both');
  const debouncedSearch = useDebouncedValue(search, 300);

  const effectiveOwner: OwnerFilter = partner ? owner : 'mine';
  const recipes = useRecipes({ owner: effectiveOwner, tags, mealTypes, search: debouncedSearch });

  // Meal types have their own chips, so tags with the same names are left out here.
  const tagNames = [
    ...new Set(
      (tagsQuery.data ?? [])
        .map((t) => t.name)
        .filter((n) => !(MEAL_TYPES as readonly string[]).includes(n)),
    ),
  ];
  const filtered = mealTypes.length > 0 || tags.length > 0 || debouncedSearch.trim() !== '';
  const showMacros = profile?.show_macros ?? false;
  const partnerName = partner?.username ? `@${partner.username}` : 'your partner';

  const header = (
    <View className="gap-3 pb-1">
      <Input
        value={search}
        onChangeText={setSearch}
        placeholder="Search recipes"
        accessibilityLabel="Search recipes"
        autoCorrect={false}
        returnKeyType="search"
      />
      {partner ? (
        <SegmentedControl
          segments={OWNER_SEGMENTS}
          value={owner}
          onChange={setOwner}
          accessibilityLabel="Whose recipes"
        />
      ) : null}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="gap-2"
      >
        {MEAL_TYPES.map((m) => (
          <Chip
            key={m}
            label={MEAL_LABEL[m]}
            selected={mealTypes.includes(m)}
            onPress={() => setMealTypes((s) => toggle(s, m))}
          />
        ))}
      </ScrollView>
      {tagNames.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="gap-2"
        >
          {tagNames.map((t) => (
            <Chip
              key={t}
              label={t}
              accessibilityLabel={`Tag ${t}`}
              selected={tags.includes(t)}
              onPress={() => setTags((s) => toggle(s, t))}
            />
          ))}
        </ScrollView>
      ) : null}
    </View>
  );

  let empty: ReactNode;
  if (recipes.isPending) {
    empty = <ActivityIndicator color={colors.primary} className="py-8" />;
  } else if (recipes.isError) {
    empty = (
      <Card>
        <Text variant="caption" colorClassName="text-danger">
          Couldn&apos;t load recipes. {recipes.error.message}
        </Text>
      </Card>
    );
  } else {
    empty = (
      <Card className="gap-1">
        <Text className="font-semibold">{filtered ? 'No matching recipes' : 'No recipes yet'}</Text>
        <Text variant="caption" muted>
          {filtered ? 'Try fewer filters.' : 'Add your first recipe to start planning meals.'}
        </Text>
      </Card>
    );
  }

  return (
    <FlatList
      data={recipes.data ?? []}
      keyExtractor={(r) => r.id}
      ListHeaderComponent={header}
      ListEmptyComponent={<View>{empty}</View>}
      contentContainerClassName="gap-3 px-4 pt-3"
      contentContainerStyle={{ paddingBottom: 16 + bottomInset }}
      keyboardShouldPersistTaps="handled"
      renderItem={({ item }) => (
        <RecipeCard
          recipe={item}
          byline={item.owner_id !== uid ? partnerName : null}
          showMacros={showMacros}
          onPress={() => onOpen(item.id)}
        />
      )}
    />
  );
}
