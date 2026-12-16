import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  draftFromRecipe,
  MEAL_TYPES,
  useCreateTag,
  useProfile,
  useRecipe,
  useSaveRecipe,
  useSession,
  useTags,
  type MealType,
} from '@/data';
import {
  formatKcal,
  formatMacroG,
  formatMg,
  PARTIAL_COVERAGE,
  perServing,
  recipeTotals,
} from '@/domain/nutrition/macros';
import { Button, Card, Chip, Input, LoadingScreen, Screen, Text, Toggle } from '@/ui';
import { IngredientRow } from '@/ui/recipes/IngredientRow';
import { NutrientFields } from '@/ui/recipes/NutrientFields';
import { PhotoField } from '@/ui/recipes/PhotoField';
import {
  draftToForm,
  emptyIngredient,
  emptyRecipeForm,
  formToDraft,
  ingredientGrams,
  parseNum,
  rowNutrients,
  type FormErrors,
  type IngredientForm,
  type RecipeForm,
} from '@/ui/recipes/recipeForm';
import { TagPicker } from '@/ui/recipes/TagPicker';

const MEAL_LABEL: Record<MealType, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snack',
};

function toggle<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-2">
      <Text variant="heading">{title}</Text>
      {children}
    </View>
  );
}

function ComputedPreview({ form }: { form: RecipeForm }) {
  const rows = form.ingredients.filter((r) => r.name.trim() !== '');
  if (rows.length === 0) return null;
  const { totals, coverage } = recipeTotals(
    rows.map((r) => ({ grams: ingredientGrams(r), per100g: rowNutrients(r) })),
  );
  const servings = parseNum(form.servings);
  const s = perServing(totals, servings ?? Number.NaN);
  if (s.kcal == null && s.protein_g == null) {
    return (
      <Text variant="caption" muted>
        No nutrition data yet: link ingredients to foods to calculate macros.
      </Text>
    );
  }
  return (
    <Text variant="caption" muted testID="computed-preview">
      Calculated per serving: {formatKcal(s.kcal)} kcal · P {formatMacroG(s.protein_g)} g · C{' '}
      {formatMacroG(s.carbs_g)} g · F {formatMacroG(s.fat_g)} g · iron {formatMg(s.iron_mg)} mg
      {coverage < PARTIAL_COVERAGE ? ' (partial data)' : ''}
    </Text>
  );
}

export default function RecipeEditScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { session } = useSession();
  const existing = useRecipe(id);

  const title = id ? 'Edit recipe' : 'New recipe';
  if (id && existing.isPending) return <LoadingScreen />;
  if (id && (!existing.data || existing.data.owner_id !== session?.user.id)) {
    return (
      <Screen>
        <Stack.Screen options={{ title }} />
        <Card>
          <Text>
            {existing.isError ? existing.error.message : 'Only the owner can edit this recipe.'}
          </Text>
        </Card>
      </Screen>
    );
  }
  return (
    <RecipeEditor
      key={id ?? 'new'}
      id={id}
      title={title}
      initial={existing.data ? draftToForm(draftFromRecipe(existing.data)) : emptyRecipeForm()}
    />
  );
}

function RecipeEditor({ id, title, initial }: { id?: string; title: string; initial: RecipeForm }) {
  const router = useRouter();
  const { data: profile } = useProfile();
  const tags = useTags();
  const createTag = useCreateTag();
  const save = useSaveRecipe();

  const [form, setForm] = useState<RecipeForm | null>(initial);
  const [errors, setErrors] = useState<FormErrors>({});
  if (!form) return null;

  const set = (patch: Partial<RecipeForm>) => setForm((f) => (f ? { ...f, ...patch } : f));
  const setRow = (row: IngredientForm) =>
    setForm((f) =>
      f ? { ...f, ingredients: f.ingredients.map((r) => (r.key === row.key ? row : r)) } : f,
    );
  const removeRow = (key: string) =>
    setForm((f) => {
      if (!f) return f;
      const rest = f.ingredients.filter((r) => r.key !== key);
      return { ...f, ingredients: rest.length > 0 ? rest : [emptyIngredient()] };
    });

  const onSave = async () => {
    const result = formToDraft(form);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    try {
      const savedId = await save.mutateAsync(result.draft);
      if (id) router.back();
      else router.replace({ pathname: '/recipe/[id]', params: { id: savedId } });
    } catch {
      // Shown below via save.error.
    }
  };

  const errorCount = Object.keys(errors).length;

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} className="flex-1 bg-bg">
      <Stack.Screen options={{ title }} />
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerClassName="gap-5 px-4 py-4" keyboardShouldPersistTaps="handled">
          <Input
            label="Title"
            value={form.title}
            onChangeText={(t) => set({ title: t })}
            placeholder="e.g. Beef & broccoli stir-fry"
            error={errors.title}
          />
          <View className="flex-row gap-2">
            <View className="flex-1">
              <Input
                label="Servings"
                value={form.servings}
                onChangeText={(t) => set({ servings: t })}
                keyboardType="decimal-pad"
                error={errors.servings}
              />
            </View>
            <View className="flex-1">
              <Input
                label="Prep min"
                value={form.prep_min}
                onChangeText={(t) => set({ prep_min: t })}
                keyboardType="number-pad"
                error={errors.prep_min}
              />
            </View>
            <View className="flex-1">
              <Input
                label="Cook min"
                value={form.cook_min}
                onChangeText={(t) => set({ cook_min: t })}
                keyboardType="number-pad"
                error={errors.cook_min}
              />
            </View>
          </View>

          <Section title="Photo">
            <PhotoField
              value={form.image_url}
              title={form.title}
              onChange={(url) => set({ image_url: url })}
            />
          </Section>

          <Section title="Meal types">
            <View className="flex-row flex-wrap gap-2">
              {MEAL_TYPES.map((m) => (
                <Chip
                  key={m}
                  label={MEAL_LABEL[m]}
                  selected={form.meal_types.includes(m)}
                  onPress={() => set({ meal_types: toggle(form.meal_types, m) })}
                />
              ))}
            </View>
          </Section>

          <Section title="Tags">
            <TagPicker
              tags={tags.data ?? []}
              selected={form.tags}
              onToggle={(name) => setForm((f) => (f ? { ...f, tags: toggle(f.tags, name) } : f))}
              onCreate={async (name) => (await createTag.mutateAsync({ name })).name}
              creating={createTag.isPending}
            />
          </Section>

          <Section title="Ingredients">
            {form.ingredients.map((row, i) => (
              <IngredientRow
                key={row.key}
                index={i}
                row={row}
                country={profile?.country}
                errors={errors}
                onChange={setRow}
                onRemove={() => removeRow(row.key)}
              />
            ))}
            <Button
              label="+ Add ingredient"
              variant="ghost"
              onPress={() => set({ ingredients: [...form.ingredients, emptyIngredient()] })}
            />
            <ComputedPreview form={form} />
          </Section>

          <Card className="gap-3">
            <View className="flex-row items-center justify-between gap-3">
              <View className="flex-1">
                <Text className="font-semibold">Enter macros by hand</Text>
                <Text variant="caption" muted>
                  Per serving. Replaces the calculated values.
                </Text>
              </View>
              <Toggle
                value={form.manual_override}
                onValueChange={(v) => set({ manual_override: v })}
                accessibilityLabel="Enter macros by hand"
              />
            </View>
            {form.manual_override ? (
              <NutrientFields
                values={form.manualValues}
                onChange={(manualValues) => set({ manualValues })}
                basis="per serving"
                error={errors.manual}
              />
            ) : null}
          </Card>

          <Input
            label="Instructions"
            value={form.instructions}
            onChangeText={(t) => set({ instructions: t })}
            placeholder="One step per line"
            multiline
            textAlignVertical="top"
            className="min-h-[140px]"
          />

          {errorCount > 0 ? (
            <Text variant="caption" colorClassName="text-danger" accessibilityLiveRegion="polite">
              Please fix the highlighted field{errorCount > 1 ? 's' : ''}.
            </Text>
          ) : null}
          {save.isError ? (
            <Text variant="caption" colorClassName="text-danger">
              {save.error.message}
            </Text>
          ) : null}
          <Button label="Save recipe" onPress={() => void onSave()} loading={save.isPending} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
