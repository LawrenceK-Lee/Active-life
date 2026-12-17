import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { MealType } from '@/data';
import { isValidIsoDate } from '@/domain/dates';
import { Button } from '@/ui';
import { PlanView } from '@/ui/eat/PlanView';
import { RecipeBrowser } from '@/ui/recipes/RecipeBrowser';
import { SegmentedControl } from '@/ui/recipes/SegmentedControl';

type EatSegment = 'plan' | 'recipes';

const SEGMENTS: readonly { key: EatSegment; label: string }[] = [
  { key: 'plan', label: 'Plan' },
  { key: 'recipes', label: 'Recipes' },
];

const ADD_BUTTON_SPACE = 72;

export default function EatScreen() {
  const router = useRouter();
  // `?date=YYYY-MM-DD` (e.g. from a Calendar meal row) opens the Plan on that day; invalid → ignored.
  const params = useLocalSearchParams<{ date?: string | string[] }>();
  const rawDate = Array.isArray(params.date) ? params.date[0] : params.date;
  const focusDate = rawDate && isValidIsoDate(rawDate) ? rawDate : undefined;
  const [segment, setSegment] = useState<EatSegment>('plan');
  const [seenDate, setSeenDate] = useState(focusDate);
  if (seenDate !== focusDate) {
    setSeenDate(focusDate);
    if (focusDate) setSegment('plan');
  }
  // A planner hint's "Find a recipe" opens Recipes pre-filtered to its meal type.
  const [recipeFilter, setRecipeFilter] = useState<{ key: number; mealTypes: MealType[] }>({
    key: 0,
    mealTypes: [],
  });

  const showRecipes = (slot?: MealType) => {
    setRecipeFilter((f) => ({ key: f.key + 1, mealTypes: slot ? [slot] : [] }));
    setSegment('recipes');
  };

  // One renderer per segment.
  const body: Record<EatSegment, () => ReactNode> = {
    plan: () => <PlanView onShowRecipes={showRecipes} focusDate={focusDate} />,
    recipes: () => (
      <RecipeBrowser
        key={recipeFilter.key}
        initialMealTypes={recipeFilter.mealTypes}
        onOpen={(id) => router.push({ pathname: '/recipe/[id]', params: { id } })}
        bottomInset={ADD_BUTTON_SPACE}
      />
    ),
  };

  return (
    <SafeAreaView edges={['left', 'right']} className="flex-1 bg-bg">
      <View className="px-4 pt-3">
        <SegmentedControl
          segments={SEGMENTS}
          value={segment}
          onChange={setSegment}
          accessibilityLabel="Eat sections"
        />
      </View>
      <View className="flex-1">{body[segment]()}</View>
      {segment === 'recipes' ? (
        <View className="absolute bottom-4 right-4 flex-row gap-2">
          <Button
            label="Import"
            variant="ghost"
            className="bg-surface"
            onPress={() => router.push({ pathname: '/recipe/edit', params: { import: '1' } })}
          />
          <Button label="+ Add recipe" onPress={() => router.push('/recipe/edit')} />
        </View>
      ) : null}
    </SafeAreaView>
  );
}
