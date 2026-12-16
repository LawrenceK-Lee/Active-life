import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { useDayContext, useMealPlanMutations, useMealPlansRange } from '@/data';
import { rowsBySlot, rowsTotals } from '@/domain/nutrition';

import { Button } from '../Button';
import { Card } from '../Card';
import { Text } from '../Text';
import { DISPLAY_SLOTS, SLOT_LABEL, formatInt } from '../eat/format';

/** Today's meals (mockup 2): eaten + planned kcal against the target, and the day's slots. */
export function TodayMealsCard({ today }: { today: string }) {
  const router = useRouter();
  const { ctx } = useDayContext(today);
  const plans = useMealPlansRange(today, today);
  const m = useMealPlanMutations();
  const day = plans.data?.find((d) => d.date === today);
  const rows = day?.items ?? [];
  const bySlot = rowsBySlot(rows);
  const openEat = () => router.push('/eat');

  if (!ctx || plans.isPending) {
    return (
      <Card className="gap-1" testID="today-meals-loading">
        <Text variant="heading">Meals</Text>
        <Text variant="caption" muted>
          Loading…
        </Text>
      </Card>
    );
  }

  if (rows.length === 0) {
    const noRecipes = ctx.recipes.length === 0;
    return (
      <Card className="gap-2.5" testID="today-meals-empty">
        <Text variant="heading">Meals</Text>
        <Text variant="caption" muted>
          Nothing planned for today yet.
        </Text>
        <Button
          label="Plan today's meals"
          loading={m.suggestDay.isPending}
          onPress={() => (noRecipes ? openEat() : m.suggestDay.mutate({ ctx }))}
        />
        {m.suggestDay.error ? (
          <Text variant="caption" colorClassName="text-danger" accessibilityLiveRegion="polite">
            {m.suggestDay.error.message}
          </Text>
        ) : null}
      </Card>
    );
  }

  // Same totals as the Eat tab's progress card (eaten + planned, skipped left out).
  const totals = rowsTotals(rows, ctx.recipesById);
  const target = ctx.input.targets.kcal;
  const pct = target > 0 ? Math.min(100, Math.round((totals.kcal / target) * 100)) : 0;

  return (
    <Pressable
      testID="today-meals"
      accessibilityRole="button"
      accessibilityHint="Opens Eat"
      onPress={openEat}
      className="active:opacity-90"
    >
      <Card className="gap-2">
        <View className="flex-row items-center justify-between gap-2">
          <Text variant="heading">Meals</Text>
          <Text variant="caption" muted>
            {formatInt(totals.kcal)} / {formatInt(target)} kcal
          </Text>
        </View>
        <View
          className="h-2 overflow-hidden rounded-[4px] bg-surface-2"
          accessibilityRole="progressbar"
          accessibilityLabel="Calories planned and eaten"
          accessibilityValue={{ min: 0, max: 100, now: pct }}
        >
          <View className="h-full bg-primary" style={{ width: `${pct}%` }} />
        </View>
        {DISPLAY_SLOTS.map((slot) => {
          const row = bySlot[slot];
          if (!row) return null;
          const recipe = row.recipeId ? ctx.recipesById.get(row.recipeId) : undefined;
          const title =
            row.status === 'custom'
              ? (row.customText ?? 'Custom')
              : (recipe?.title ?? 'Recipe unavailable');
          const eaten = row.status === 'eaten' || row.status === 'custom';
          const skipped = row.status === 'skipped';
          return (
            <View
              key={slot}
              testID={`today-slot-${slot}`}
              accessible
              accessibilityLabel={`${SLOT_LABEL[slot]}: ${title}${eaten ? ', eaten' : skipped ? ', skipped' : ''}`}
              className="flex-row items-center gap-2"
            >
              <View className="flex-1">
                <Text className={`font-semibold ${skipped ? 'opacity-60' : ''}`} numberOfLines={1}>
                  {title}
                </Text>
                <Text variant="caption" muted>
                  {SLOT_LABEL[slot]}
                  {skipped ? ' · skipped' : ''}
                </Text>
              </View>
              <View
                className={`h-6 w-6 items-center justify-center rounded-pill border-[1.5px] ${eaten ? 'border-success' : 'border-border'}`}
              >
                {eaten ? (
                  <Text variant="caption" colorClassName="text-success" className="font-bold">
                    ✓
                  </Text>
                ) : null}
              </View>
            </View>
          );
        })}
      </Card>
    </Pressable>
  );
}
