import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { useFood, useFoodSearch, type FoodHit } from '@/data';
import { PROVIDER_LABEL, providerOfRef, roundTo } from '@/domain/nutrition/macros';
import { matchPortion, UNITS, type Unit } from '@/domain/nutrition/units';
import { useTheme } from '@/theme';

import { Input } from '../Input';
import { Text } from '../Text';
import { NutrientFields } from './NutrientFields';
import { PickerSheet, type PickerOption } from './PickerSheet';
import {
  emptyNutrientText,
  ingredientGrams,
  needsTypedGrams,
  nutrientText,
  type IngredientForm,
} from './recipeForm';

const UNIT_HINT: Partial<Record<Unit, string>> = {
  g: 'grams',
  kg: 'kilograms',
  mg: 'milligrams',
  ml: 'millilitres',
  l: 'litres',
  tsp: '5 ml',
  tbsp: '15 ml',
  cup: '250 ml',
  oz: 'ounces',
  lb: 'pounds',
};

const MAX_HITS = 8;

export interface IngredientRowProps {
  index: number;
  row: IngredientForm;
  country: string | null | undefined;
  errors: Record<string, string>;
  onChange: (row: IngredientForm) => void;
  onRemove: () => void;
}

export function IngredientRow({
  index,
  row,
  country,
  errors,
  onChange,
  onRemove,
}: IngredientRowProps) {
  const { colors } = useTheme();
  const [searching, setSearching] = useState(false);
  const [unitOpen, setUnitOpen] = useState(false);
  const [showNutrients, setShowNutrients] = useState(row.manual);

  const search = useFoodSearch(searching ? row.name : '', country);
  const food = useFood(row.food_ref);

  // Once the linked food's detail arrives, take its nutrients and portions.
  const detail = food.data;
  useEffect(() => {
    if (!detail || detail.ref !== row.food_ref) return;
    if (row.foodNutrients === detail.nutrients && row.portions === detail.portions) return;
    onChange({ ...row, foodNutrients: detail.nutrients, portions: detail.portions });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail, row.food_ref]);

  const pick = (hit: FoodHit) => {
    setSearching(false);
    onChange({
      ...row,
      name: hit.name,
      food_ref: hit.ref,
      foodNutrients: hit.nutrients ?? null,
      portions: hit.portions ?? [],
    });
  };

  const grams = ingredientGrams(row);
  const askGrams = needsTypedGrams(row);
  const provider = providerOfRef(row.food_ref);
  const label = `Ingredient ${index + 1}`;
  const err = (field: string) => errors[`ingredients.${row.key}.${field}`];

  const unitOptions: PickerOption<Unit>[] = UNITS.map((u) => {
    if (u === 'piece' || u === 'serving') {
      const p = matchPortion(u, row.portions);
      return {
        value: u,
        label: u,
        hint: p ? `${p.label} = ${roundTo(p.grams, 1)} g` : 'enter grams',
      };
    }
    return { value: u, label: u, hint: UNIT_HINT[u] };
  });

  const hits = (search.data ?? []).slice(0, MAX_HITS);
  const dropdownOpen = searching && row.name.trim().length >= 2;

  return (
    <View
      className="gap-2 rounded-card border border-border bg-surface p-3"
      testID={`ingredient-${index}`}
    >
      <View className="flex-row items-start gap-2">
        <View className="flex-1">
          <Input
            accessibilityLabel={`${label} name`}
            placeholder="Search foods, e.g. beef rump"
            value={row.name}
            error={err('name')}
            autoCorrect={false}
            onChangeText={(name) => {
              setSearching(true);
              // Editing the name unlinks the food; the row stays as free text until a hit is picked.
              onChange({ ...row, name, food_ref: null, foodNutrients: null, portions: [] });
            }}
          />
        </View>
        <Pressable
          onPress={onRemove}
          accessibilityRole="button"
          accessibilityLabel={`Remove ${label.toLowerCase()}`}
          className="min-h-[44px] min-w-[44px] items-center justify-center"
        >
          <Text variant="heading" muted>
            ✕
          </Text>
        </Pressable>
      </View>

      {dropdownOpen ? (
        <View
          className="overflow-hidden rounded-input border border-border bg-surface"
          testID="food-dropdown"
        >
          {search.isFetching && hits.length === 0 ? (
            <ActivityIndicator color={colors.primary} className="py-3" />
          ) : null}
          {search.isError ? (
            <Text variant="caption" colorClassName="text-danger" className="px-3 py-2">
              {search.error.message}
            </Text>
          ) : null}
          {hits.map((h) => (
            <Pressable
              key={h.ref}
              accessibilityRole="button"
              accessibilityLabel={`Use ${h.name}`}
              onPress={() => pick(h)}
              className="min-h-[44px] justify-center border-b border-border px-3 py-2 active:bg-surface-2"
            >
              <Text variant="caption" numberOfLines={2}>
                {h.name}
              </Text>
              {h.nutrients?.kcal != null ? (
                <Text variant="caption" muted className="text-[11px]">
                  {Math.round(h.nutrients.kcal)} kcal / 100 g · {PROVIDER_LABEL[h.provider]}
                </Text>
              ) : null}
            </Pressable>
          ))}
          {!search.isFetching && !search.isError && search.data && hits.length === 0 ? (
            <Text variant="caption" muted className="px-3 py-2">
              No foods found.
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Keep as free text"
            onPress={() => setSearching(false)}
            className="min-h-[44px] justify-center px-3 py-2 active:bg-surface-2"
          >
            <Text variant="caption" colorClassName="text-primary" className="font-semibold">
              Keep &quot;{row.name.trim()}&quot; as free text
            </Text>
          </Pressable>
        </View>
      ) : null}

      <View className="flex-row items-start gap-2">
        <View className="w-[96px]">
          <Input
            accessibilityLabel={`${label} quantity`}
            placeholder="Qty"
            value={row.qty}
            error={err('qty')}
            keyboardType="decimal-pad"
            onChangeText={(qty) => onChange({ ...row, qty })}
          />
        </View>
        <Pressable
          onPress={() => setUnitOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={`${label} unit, ${row.unit}`}
          className="min-h-[44px] min-w-[72px] flex-row items-center justify-center gap-1 rounded-input border-[1.5px] border-border bg-surface px-3"
        >
          <Text>{row.unit}</Text>
          <Text muted>▾</Text>
        </Pressable>
        <View className="flex-1 justify-center">
          {askGrams ? (
            <Input
              accessibilityLabel={`${label} weight in grams`}
              placeholder="Weight (g)"
              value={row.grams}
              error={err('grams')}
              keyboardType="decimal-pad"
              onChangeText={(g) => onChange({ ...row, grams: g })}
            />
          ) : (
            <Text variant="caption" muted className="min-h-[44px] py-3">
              {grams != null ? `= ${roundTo(grams, 1)} g` : ''}
            </Text>
          )}
        </View>
      </View>

      <View className="flex-row items-center justify-between">
        <Text variant="caption" muted className="flex-1">
          {row.manual
            ? 'Nutrients entered by hand'
            : provider
              ? `Linked · ${PROVIDER_LABEL[provider]}${food.isFetching ? ' · loading…' : ''}`
              : 'Unlinked · no nutrients'}
        </Text>
        <Pressable
          onPress={() => setShowNutrients((s) => !s)}
          accessibilityRole="button"
          accessibilityLabel={`${label} nutrients`}
          accessibilityState={{ expanded: showNutrients }}
          className="min-h-[44px] justify-center px-1"
        >
          <Text variant="caption" colorClassName="text-primary" className="font-semibold">
            {showNutrients ? 'Hide nutrients' : 'Nutrients'}
          </Text>
        </Pressable>
      </View>

      {showNutrients ? (
        <View className="gap-2">
          <View className="flex-row items-center justify-between">
            <Text variant="caption" className="flex-1">
              Enter nutrients per 100 g by hand
            </Text>
            <Pressable
              accessibilityRole="switch"
              accessibilityLabel={`${label} manual nutrients`}
              accessibilityState={{ checked: row.manual }}
              onPress={() =>
                onChange({
                  ...row,
                  manual: !row.manual,
                  manualValues: row.manual ? emptyNutrientText() : nutrientText(row.foodNutrients),
                })
              }
              className={`min-h-[32px] justify-center rounded-pill px-3 ${row.manual ? 'bg-primary' : 'bg-surface-2'}`}
            >
              <Text
                variant="caption"
                className="font-semibold"
                colorClassName={row.manual ? 'text-primary-contrast' : 'text-text'}
              >
                {row.manual ? 'On' : 'Off'}
              </Text>
            </Pressable>
          </View>
          {row.manual ? (
            <NutrientFields
              values={row.manualValues}
              onChange={(manualValues) => onChange({ ...row, manualValues })}
              basis="per 100 g"
              error={err('manual')}
            />
          ) : row.foodNutrients ? (
            <Text variant="caption" muted>
              Per 100 g: {Math.round(row.foodNutrients.kcal ?? 0)} kcal · P{' '}
              {roundTo(row.foodNutrients.protein_g ?? 0, 1)} g · C{' '}
              {roundTo(row.foodNutrients.carbs_g ?? 0, 1)} g · F{' '}
              {roundTo(row.foodNutrients.fat_g ?? 0, 1)} g · iron{' '}
              {roundTo(row.foodNutrients.iron_mg ?? 0, 1)} mg
            </Text>
          ) : null}
        </View>
      ) : null}

      <PickerSheet
        visible={unitOpen}
        title="Unit"
        options={unitOptions}
        value={row.unit}
        onSelect={(unit) => onChange({ ...row, unit })}
        onClose={() => setUnitOpen(false)}
      />
    </View>
  );
}
