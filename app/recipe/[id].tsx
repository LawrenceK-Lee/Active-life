import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  mondayOf,
  todayIso,
  totalMinutes,
  useDeleteRecipe,
  useMealPlanMutations,
  usePartner,
  useProfile,
  useRecipe,
  useSession,
  useUpdateProfile,
} from '@/data';
import { attributionLine, formatQty, PARTIAL_COVERAGE, scaleQty } from '@/domain/nutrition/macros';
import { Button, Card, LoadingScreen, Screen, Text, Toggle } from '@/ui';
import { AddToPlanSheet } from '@/ui/eat/AddToPlanSheet';
import { dayLabel, SLOT_LABEL } from '@/ui/eat/format';
import { confirmDestructive } from '@/ui/recipes/confirm';
import { MacroGrid } from '@/ui/recipes/MacroGrid';
import { RecipeImage } from '@/ui/recipes/RecipeImage';
import { Stepper } from '@/ui/recipes/Stepper';
import { displayTags, TagChip } from '@/ui/recipes/TagChip';

function steps(instructions: string | null): string[] {
  return (instructions ?? '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export default function RecipeDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { session } = useSession();
  const recipeQuery = useRecipe(id);
  const { data: profile } = useProfile();
  const { data: partner } = usePartner();
  const updateProfile = useUpdateProfile();
  const del = useDeleteRecipe();
  const { setSlot } = useMealPlanMutations();
  const [planOpen, setPlanOpen] = useState(false);
  const [added, setAdded] = useState<string | null>(null);

  const recipe = recipeQuery.data;
  const [servings, setServings] = useState<number | null>(null);
  const [showMacros, setShowMacros] = useState<boolean | null>(null);

  if (recipeQuery.isPending) return <LoadingScreen />;
  if (!recipe) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Recipe' }} />
        <Card className="gap-2">
          <Text className="font-semibold">
            {recipeQuery.isError ? "Couldn't load this recipe" : 'Recipe not found'}
          </Text>
          <Text variant="caption" muted>
            {recipeQuery.isError
              ? recipeQuery.error.message
              : 'It may have been deleted, or it is no longer shared with you.'}
          </Text>
        </Card>
      </Screen>
    );
  }

  const isOwner = recipe.owner_id === session?.user.id;
  const author = isOwner ? profile?.username : partner?.username;
  const minutes = totalMinutes(recipe);
  const meta = [author ? `by @${author}` : null, minutes != null ? `${minutes} min` : null]
    .filter(Boolean)
    .join(' · ');
  const chosen = servings ?? Math.max(1, Math.round(recipe.servings));
  const macrosOn = showMacros ?? profile?.show_macros ?? false;
  const n = recipe.nutrients;
  const partial = !!n && !recipe.manual_override && n.coverage < PARTIAL_COVERAGE;
  const instructionSteps = steps(recipe.instructions);
  const tags = displayTags(recipe.meal_types, recipe.tags);

  const onToggleMacros = (value: boolean) => {
    setShowMacros(value);
    updateProfile.mutate({ show_macros: value });
  };

  const onDelete = async () => {
    const ok = await confirmDestructive(
      'Delete recipe?',
      `"${recipe.title}" will be removed for good.`,
      'Delete',
    );
    if (!ok) return;
    del.mutate({ id: recipe.id, image_url: recipe.image_url }, { onSuccess: () => router.back() });
  };

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} className="flex-1 bg-bg">
      <Stack.Screen options={{ title: 'Recipe' }} />
      <ScrollView contentContainerClassName="pb-6">
        <RecipeImage
          uri={recipe.image_url}
          title={recipe.title}
          className="h-[200px] w-full"
          showInitial
        />
        <View className="gap-3 px-4 pt-4">
          <View className="gap-1">
            <Text variant="title">{recipe.title}</Text>
            {meta ? <Text muted>{meta}</Text> : null}
          </View>
          {tags.length > 0 ? (
            <View className="flex-row flex-wrap gap-1.5">
              {tags.map((t) => (
                <TagChip key={t} name={t} />
              ))}
            </View>
          ) : null}

          <Card className="flex-row items-center justify-between py-2.5">
            <Text>Servings</Text>
            <Stepper value={chosen} onChange={setServings} label="Servings" />
          </Card>

          <Card className="gap-2.5">
            <View className="flex-row items-center justify-between">
              <Text variant="heading">Show macros</Text>
              <Toggle
                value={macrosOn}
                onValueChange={onToggleMacros}
                accessibilityLabel="Show macros"
                testID="show-macros"
              />
            </View>
            {macrosOn ? (
              n ? (
                <>
                  <MacroGrid n={n} />
                  <Text variant="caption" muted className="text-[11px]">
                    {attributionLine(n.sources, recipe.manual_override)}
                  </Text>
                  {partial ? (
                    <Text variant="caption" colorClassName="text-warning">
                      Partial data: about {Math.round((1 - n.coverage) * 100)}% of the ingredients
                      by weight have no nutrition info, so these numbers are low.
                    </Text>
                  ) : null}
                </>
              ) : (
                <Text variant="caption" muted>
                  No nutrition info yet. Link ingredients to foods, or enter macros by hand.
                </Text>
              )
            ) : null}
          </Card>

          <Button label="Add to plan" testID="add-to-plan" onPress={() => setPlanOpen(true)} />
          {added ? (
            <Text variant="caption" colorClassName="text-success" accessibilityLiveRegion="polite">
              {added}
            </Text>
          ) : null}

          <Text variant="heading" className="pt-2">
            Ingredients
          </Text>
          {recipe.ingredients.length === 0 ? (
            <Text muted>No ingredients listed.</Text>
          ) : (
            <Card className="gap-2">
              {recipe.ingredients.map((ing) => {
                const qty = scaleQty(ing.qty, recipe.servings, chosen);
                const amount = [formatQty(qty), ing.unit && qty != null ? ing.unit : null]
                  .filter(Boolean)
                  .join(' ');
                return (
                  <View key={ing.id} className="flex-row gap-3">
                    <Text className="min-w-[72px] font-semibold">{amount || '–'}</Text>
                    <Text className="flex-1">{ing.name}</Text>
                  </View>
                );
              })}
            </Card>
          )}

          <Text variant="heading" className="pt-2">
            Instructions
          </Text>
          {instructionSteps.length === 0 ? (
            <Text muted>No instructions yet.</Text>
          ) : (
            <View className="gap-2">
              {instructionSteps.map((s, i) => (
                <View key={i} className="flex-row gap-3">
                  <Text className="min-w-[20px] font-bold" colorClassName="text-primary">
                    {i + 1}
                  </Text>
                  <Text className="flex-1">{s}</Text>
                </View>
              ))}
            </View>
          )}

          {isOwner ? (
            <View className="flex-row gap-3 pt-4">
              <Button
                label="Edit"
                variant="ghost"
                className="flex-1"
                onPress={() => router.push({ pathname: '/recipe/edit', params: { id: recipe.id } })}
              />
              <Button
                label="Delete"
                variant="ghost"
                className="flex-1"
                loading={del.isPending}
                onPress={() => void onDelete()}
              />
            </View>
          ) : null}
          {del.isError ? (
            <Text variant="caption" colorClassName="text-danger">
              {del.error.message}
            </Text>
          ) : null}
        </View>
      </ScrollView>
      <AddToPlanSheet
        visible={planOpen}
        recipeTitle={recipe.title}
        mealTypes={recipe.meal_types}
        today={todayIso()}
        weekStart={mondayOf(todayIso())}
        saving={setSlot.isPending}
        error={setSlot.error?.message}
        onClose={() => setPlanOpen(false)}
        onAdd={({ date, slot, servings }) =>
          setSlot.mutate(
            { date, slot, recipeId: recipe.id, servings, pinned: true },
            {
              onSuccess: () => {
                setPlanOpen(false);
                setAdded(`Added to your plan: ${SLOT_LABEL[slot]}, ${dayLabel(date)}.`);
              },
            },
          )
        }
      />
    </SafeAreaView>
  );
}
