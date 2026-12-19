import { Platform, Pressable, View } from 'react-native';

import type { PlanItemStatus, Slot } from '@/domain/nutrition';

import { Text } from '../Text';
import { RecipeImage } from '../recipes/RecipeImage';
import { SLOT_LABEL } from './format';

// react-native-web ignores hitSlop: a centred, invisible 44px hit area (public/index.html) stands in on web.
const WEB_HIT = Platform.OS === 'web' ? ' web-hit-44' : '';

export interface SlotRowProps {
  slot: Slot;
  /** Recipe title, custom label, or null for an empty slot. */
  title: string | null;
  /** e.g. "1 serving · 420 kcal". */
  meta?: string | null;
  imageUri?: string | null;
  status: PlanItemStatus | null;
  /** A planned item the user did not choose. */
  suggested: boolean;
  reasons?: readonly string[];
  readOnly: boolean;
  onOpenActions: () => void;
}

const CHIP: Partial<Record<PlanItemStatus, { label: string; color?: string }>> = {
  eaten: { label: 'Eaten ✓', color: 'text-success' },
  skipped: { label: 'Skipped' },
  custom: { label: 'Custom' },
};

/** One planner slot: thumbnail, label, title, servings/kcal, status chip, ⋯ actions. */
export function SlotRow({
  slot,
  title,
  meta,
  imageUri,
  status,
  suggested,
  reasons = [],
  readOnly,
  onOpenActions,
}: SlotRowProps) {
  const chip = status ? CHIP[status] : undefined;
  const label = `${SLOT_LABEL[slot]}${suggested ? ' · suggested' : ''}`;
  return (
    <Pressable
      testID={`slot-${slot}`}
      disabled={readOnly}
      onLongPress={onOpenActions}
      accessibilityLabel={[label, title ?? 'Nothing planned', meta, chip?.label]
        .filter(Boolean)
        .join(', ')}
      className="flex-row items-center gap-2.5"
    >
      <RecipeImage uri={imageUri} title={title ?? ''} className="h-11 w-11 rounded-[10px]" />
      <View className="flex-1 gap-0.5">
        <Text variant="caption" muted className="text-[11px]">
          {label}
        </Text>
        <Text className={`font-semibold ${title ? '' : 'opacity-60'}`} numberOfLines={2}>
          {title ?? 'Nothing planned'}
        </Text>
        {meta ? (
          <Text variant="caption" muted className="text-[11px]">
            {meta}
          </Text>
        ) : null}
        {suggested && reasons.length > 0 ? (
          <Text variant="caption" muted className="text-[11px] italic" testID={`reasons-${slot}`}>
            {reasons.join(' · ')}
          </Text>
        ) : null}
      </View>
      {chip ? (
        <View className="rounded-pill bg-surface-2 px-2.5 py-1">
          <Text
            variant="caption"
            className="text-[11px]"
            colorClassName={chip.color}
            muted={!chip.color}
          >
            {chip.label}
          </Text>
        </View>
      ) : null}
      {readOnly ? null : (
        <Pressable
          testID={`slot-actions-${slot}`}
          accessibilityRole="button"
          accessibilityLabel={`${SLOT_LABEL[slot]} actions`}
          onPress={onOpenActions}
          hitSlop={6}
          className={`h-11 w-9 items-center justify-center active:opacity-80${WEB_HIT}`}
        >
          <Text variant="heading" muted>
            ⋯
          </Text>
        </Pressable>
      )}
    </Pressable>
  );
}
