import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';

import {
  mondayOf,
  todayIso,
  useCycleEnabled,
  useDayContext,
  useDayNotes,
  useMealPlanMutations,
  useMealPlansRange,
  useRecipes,
} from '@/data';
import { addDays } from '@/domain/dates';
import {
  dayPlanFromRows,
  fallbackReasons,
  rowsBySlot,
  rowsTotals,
  swapOptions,
  type PlanItemRow,
  type RecipeLite,
  type Slot,
} from '@/domain/nutrition';
import { useTheme } from '@/theme';

import { Button } from '../Button';
import { Card } from '../Card';
import { Text } from '../Text';
import { CustomEntrySheet } from './CustomEntrySheet';
import { DayProgressCard } from './DayProgressCard';
import { DISPLAY_SLOTS, dayLabel, formatInt, formatServings } from './format';
import { HintCard } from './HintCard';
import { RecipePickerSheet } from './RecipePickerSheet';
import { SlotActionsSheet } from './SlotActionsSheet';
import { SlotRow } from './SlotRow';
import { SwapSheet } from './SwapSheet';
import { WeekStrip } from './WeekStrip';

export interface PlanViewProps {
  /** Switch to the Recipes segment, pre-filtered to a meal type when given. */
  onShowRecipes: (slot?: Slot) => void;
  /** A valid YYYY-MM-DD to open on (its week in the strip; default today); changes re-focus. */
  focusDate?: string;
}

type SheetState = { kind: 'actions' | 'swap' | 'pick' | 'custom'; slot: Slot } | null;

/** The Plan segment of the Eat tab (mockup 7). */
export function PlanView({ onShowRecipes, focusDate }: PlanViewProps) {
  const router = useRouter();
  const { colors } = useTheme();
  const today = todayIso();
  const [weekStart, setWeekStart] = useState(() => mondayOf(focusDate ?? today));
  const [selected, setSelected] = useState(focusDate ?? today);

  // Re-focus when the route's date changes (dropping it, e.g. Today's meals card, means today).
  const focusTarget = focusDate ?? today;
  const [focused, setFocused] = useState(focusTarget);
  if (focused !== focusTarget) {
    setFocused(focusTarget);
    setSelected(focusTarget);
    setWeekStart(mondayOf(focusTarget));
  }
  const [sheet, setSheet] = useState<SheetState>(null);

  const plans = useMealPlansRange(weekStart, addDays(weekStart, 6));
  const { ctx } = useDayContext(selected);
  const notes = useDayNotes(selected);
  const recipesQuery = useRecipes({ owner: 'both' });
  const cycleEnabled = useCycleEnabled();
  const m = useMealPlanMutations();

  const day = plans.data?.find((d) => d.date === selected);
  const rows: PlanItemRow[] = useMemo(() => day?.items ?? [], [day]);
  const bySlot = rowsBySlot(rows);
  const finalised = !!day?.finalisedAt;
  const finalisedDates = useMemo(
    () => new Set((plans.data ?? []).filter((d) => d.finalisedAt).map((d) => d.date)),
    [plans.data],
  );
  const images = useMemo(
    () => new Map((recipesQuery.data ?? []).map((r) => [r.id, r.image_url])),
    [recipesQuery.data],
  );

  const moveWeek = (days: number) => {
    const next = addDays(weekStart, days);
    setWeekStart(next);
    setSelected(next === mondayOf(today) ? today : next);
  };

  if (!ctx || plans.isPending) {
    return <ActivityIndicator color={colors.primary} className="py-8" />;
  }

  const close = () => setSheet(null);
  const sheetSlot = sheet?.slot ?? 'breakfast';
  const sheetRow = bySlot[sheetSlot];
  const sheetRecipe = sheetRow?.recipeId ? ctx.recipesById.get(sheetRow.recipeId) : undefined;
  const hasRecipe = !!sheetRecipe && sheetRow?.status !== 'custom';

  const swapList =
    sheet?.kind === 'swap'
      ? swapOptions(
          sheet.slot,
          dayPlanFromRows(selected, rows, ctx.recipesById, ctx.input.targets, notes.hints),
          ctx.input,
        )
      : [];

  const pickRecipe = (recipe: RecipeLite, servings: number) => {
    m.setSlot.mutate({
      date: selected,
      slot: sheetSlot,
      recipeId: recipe.id,
      servings,
      pinned: true,
    });
    close();
  };

  const errors = [
    m.setSlot,
    m.setServings,
    m.markEaten,
    m.markSkipped,
    m.setCustom,
    m.clearSlot,
    m.suggestDay,
    m.suggestWeek,
    m.finaliseDay,
    m.unfinaliseDay,
  ]
    .map((x) => x.error?.message)
    .filter(Boolean);

  const noRecipes = ctx.recipes.length === 0;
  const totals = rowsTotals(rows, ctx.recipesById);

  return (
    <ScrollView contentContainerClassName="gap-3 px-4 pb-8 pt-3">
      <WeekStrip
        weekStart={weekStart}
        selected={selected}
        today={today}
        finalised={finalisedDates}
        onSelect={setSelected}
        onPrevWeek={() => moveWeek(-7)}
        onNextWeek={() => moveWeek(7)}
      />

      <Text variant="heading">
        {selected === today ? `Today · ${dayLabel(selected)}` : dayLabel(selected)}
      </Text>

      {noRecipes ? (
        <Card className="gap-2" testID="no-recipes">
          <Text className="font-semibold">Add a few recipes to get suggestions</Text>
          <Button label="Go to Recipes" variant="ghost" onPress={() => onShowRecipes()} />
        </Card>
      ) : null}

      <DayProgressCard totals={totals} targets={ctx.input.targets} showIron={cycleEnabled} />

      {ctx.estimated ? (
        <Pressable
          testID="targets-estimated"
          accessibilityRole="link"
          accessibilityLabel="Targets are estimated. Add body metrics in Settings."
          onPress={() => router.push('/settings')}
          className="-mt-1 active:opacity-80"
        >
          <Text variant="caption" muted>
            Targets are estimated.{' '}
            <Text variant="caption" colorClassName="text-primary">
              Add body metrics in Settings ›
            </Text>
          </Text>
        </Pressable>
      ) : null}

      <Card className="gap-2.5 p-3">
        {DISPLAY_SLOTS.map((slot) => {
          const row = bySlot[slot];
          const hint = notes.hints[slot];
          if (!row && hint) {
            return (
              <HintCard
                key={slot}
                hint={hint}
                readOnly={finalised}
                onFindRecipe={() => onShowRecipes(slot)}
                onAddCustom={() => setSheet({ kind: 'custom', slot })}
              />
            );
          }
          const recipe = row?.recipeId ? ctx.recipesById.get(row.recipeId) : undefined;
          const isCustom = row?.status === 'custom';
          const suggested = row?.status === 'planned' && !row.pinned;
          const title = !row
            ? null
            : isCustom
              ? (row.customText ?? 'Custom')
              : (recipe?.title ?? 'Recipe unavailable');
          const kcal = isCustom
            ? row?.customNutrients?.kcal
            : recipe?.perServing.kcal != null && row
              ? recipe.perServing.kcal * row.servings
              : null;
          const meta = row
            ? [
                isCustom ? null : formatServings(row.servings),
                kcal != null ? `${formatInt(kcal)} kcal` : null,
              ]
                .filter(Boolean)
                .join(' · ')
            : null;
          const reasons =
            suggested && recipe
              ? (notes.reasons[slot] ?? fallbackReasons(recipe, slot, ctx.input)).filter(
                  // Servings are already in the meta line.
                  (r) => !/servings$/.test(r),
                )
              : [];
          return (
            <SlotRow
              key={slot}
              slot={slot}
              title={title}
              meta={meta}
              imageUri={recipe ? images.get(recipe.id) : null}
              status={row?.status === 'planned' ? null : (row?.status ?? null)}
              suggested={suggested}
              reasons={reasons}
              readOnly={finalised}
              onOpenActions={() => setSheet({ kind: 'actions', slot })}
            />
          );
        })}
      </Card>

      {finalised ? (
        <Card className="gap-2" testID="finalised">
          <Text className="font-semibold">Day finalised ✓</Text>
          <Text variant="caption" muted>
            It shows on your calendar. Edit the day to change anything.
          </Text>
          <Button
            label="Edit day"
            variant="ghost"
            loading={m.unfinaliseDay.isPending}
            onPress={() => m.unfinaliseDay.mutate({ date: selected })}
          />
        </Card>
      ) : (
        <>
          <View className="flex-row gap-3">
            <Button
              label="Suggest my day"
              variant="ghost"
              className="flex-1"
              disabled={noRecipes}
              loading={m.suggestDay.isPending}
              onPress={() => m.suggestDay.mutate({ ctx })}
            />
            <Button
              label="Finalise day"
              className="flex-1"
              loading={m.finaliseDay.isPending}
              onPress={() => m.finaliseDay.mutate({ date: selected })}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Suggest my week"
            disabled={noRecipes || m.suggestWeek.isPending}
            onPress={() => m.suggestWeek.mutate({ weekStart, ctx })}
            className={`min-h-[44px] items-center justify-center active:opacity-80 ${noRecipes ? 'opacity-50' : ''}`}
          >
            <Text className="font-semibold" colorClassName="text-primary">
              {m.suggestWeek.isPending ? 'Suggesting your week…' : 'Suggest my week ›'}
            </Text>
          </Pressable>
        </>
      )}

      {errors.length > 0 ? (
        <Text variant="caption" colorClassName="text-danger" accessibilityLiveRegion="polite">
          {errors[0]}
        </Text>
      ) : null}

      <SlotActionsSheet
        visible={sheet?.kind === 'actions'}
        slot={sheetSlot}
        title={
          sheetRow?.status === 'custom'
            ? (sheetRow.customText ?? 'Custom')
            : (sheetRecipe?.title ?? null)
        }
        status={sheetRow?.status ?? null}
        hasRecipe={hasRecipe}
        servings={sheetRow?.servings ?? 1}
        onClose={close}
        onEaten={() => {
          m.markEaten.mutate({ date: selected, slot: sheetSlot, ctx });
          close();
        }}
        onSkip={() => {
          m.markSkipped.mutate({ date: selected, slot: sheetSlot, ctx });
          close();
        }}
        onSwap={() => setSheet({ kind: 'swap', slot: sheetSlot })}
        onCustom={() => setSheet({ kind: 'custom', slot: sheetSlot })}
        onServings={(servings) =>
          m.setServings.mutate({ date: selected, slot: sheetSlot, servings })
        }
        onClear={() => {
          m.clearSlot.mutate({ date: selected, slot: sheetSlot });
          close();
        }}
      />
      <SwapSheet
        visible={sheet?.kind === 'swap'}
        slot={sheetSlot}
        options={swapList}
        onPick={pickRecipe}
        onChooseAny={() => setSheet({ kind: 'pick', slot: sheetSlot })}
        onClose={close}
      />
      <RecipePickerSheet
        visible={sheet?.kind === 'pick'}
        slot={sheetSlot}
        recipes={ctx.recipes}
        onPick={(r) => pickRecipe(r, 1)}
        onClose={close}
      />
      <CustomEntrySheet
        visible={sheet?.kind === 'custom'}
        slot={sheetSlot}
        saving={m.setCustom.isPending}
        onSave={(label, nutrients) => {
          m.setCustom.mutate({ date: selected, slot: sheetSlot, ctx, label, nutrients });
          close();
        }}
        onClose={close}
      />
    </ScrollView>
  );
}
