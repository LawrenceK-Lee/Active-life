import { Pressable, View } from 'react-native';

import { totalMinutes, type RecipeSummary } from '@/data/recipes';
import { formatKcal, formatMacroG } from '@/domain/nutrition/macros';

import { Text } from '../Text';
import { RecipeImage } from './RecipeImage';
import { displayTags, TagChip } from './TagChip';

export interface RecipeCardProps {
  recipe: RecipeSummary;
  /** "@username" of the owner when it is the partner's recipe; null for mine. */
  byline: string | null;
  showMacros: boolean;
  onPress: () => void;
}

const MAX_TAGS = 3;

export function RecipeCard({ recipe, byline, showMacros, onPress }: RecipeCardProps) {
  const minutes = totalMinutes(recipe);
  const tags = displayTags(recipe.meal_types, recipe.tags).slice(0, MAX_TAGS);
  const meta = [minutes != null ? `${minutes} min` : null, byline ? `by ${byline}` : null]
    .filter(Boolean)
    .join(' · ');
  const n = recipe.nutrients;
  const macros =
    showMacros && n && (n.kcal != null || n.protein_g != null)
      ? `${formatKcal(n.kcal)} kcal · ${n.protein_g == null ? '–' : formatMacroG(n.protein_g)}g protein`
      : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[recipe.title, meta, macros].filter(Boolean).join(', ')}
      onPress={onPress}
      className="flex-row gap-3 rounded-card border border-border bg-surface p-3 active:opacity-80"
    >
      <RecipeImage
        uri={recipe.image_url}
        title={recipe.title}
        className="h-[72px] w-[72px] rounded-input"
      />
      <View className="flex-1 gap-1">
        <Text className="font-semibold" numberOfLines={2}>
          {recipe.title}
        </Text>
        {meta ? (
          <Text variant="caption" muted>
            {meta}
          </Text>
        ) : null}
        {tags.length > 0 ? (
          <View className="flex-row flex-wrap gap-1">
            {tags.map((t) => (
              <TagChip key={t} name={t} />
            ))}
          </View>
        ) : null}
        {macros ? (
          <Text variant="caption" colorClassName="text-primary" className="font-semibold">
            {macros} / serving
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}
