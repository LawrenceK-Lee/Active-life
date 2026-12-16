import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Card, Text } from '@/ui';
import { RecipeBrowser } from '@/ui/recipes/RecipeBrowser';
import { SegmentedControl } from '@/ui/recipes/SegmentedControl';

type EatSegment = 'plan' | 'recipes';

const SEGMENTS: readonly { key: EatSegment; label: string }[] = [
  { key: 'plan', label: 'Plan' },
  { key: 'recipes', label: 'Recipes' },
];

function PlanPlaceholder() {
  return (
    <View className="px-4 pt-3">
      <Card className="gap-1">
        <Text className="font-semibold">Meal planner coming soon</Text>
        <Text variant="caption" muted>
          Plan your week from your recipes here.
        </Text>
      </Card>
    </View>
  );
}

const ADD_BUTTON_SPACE = 72;

export default function EatScreen() {
  const router = useRouter();
  const [segment, setSegment] = useState<EatSegment>('recipes');

  // One renderer per segment; the meal planner (task 14) replaces PlanPlaceholder.
  const body: Record<EatSegment, () => ReactNode> = {
    plan: () => <PlanPlaceholder />,
    recipes: () => (
      <RecipeBrowser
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
        <View className="absolute bottom-4 right-4">
          <Button label="+ Add recipe" onPress={() => router.push('/recipe/edit')} />
        </View>
      ) : null}
    </SafeAreaView>
  );
}
