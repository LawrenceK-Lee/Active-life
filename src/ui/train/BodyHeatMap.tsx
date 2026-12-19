import { View } from 'react-native';
import Body from 'react-native-body-highlighter';

import { useBodyFigure } from '@/data/bodyFigure';
import {
  BODY_SLUGS,
  MUSCLE_LABELS,
  isDatasetMuscle,
  toBodyHighlighter,
  type BodyFigure,
  type DatasetMuscle,
  type MuscleLoad,
} from '@/domain/training';
import { useTheme } from '@/theme';

import { Text } from '../Text';

/** Opacity per highlighter intensity (1 = light touch … 3 = main target), as in the mockup. */
export const HEAT_OPACITY = [0.3, 0.55, 1] as const;

/** `#RRGGBB` theme colour → `rgba(…)` with alpha (SVG fills can't take className). */
export function withAlpha(hex: string, alpha: number): string {
  const value = hex.replace('#', '');
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export interface BodyHeatMapProps {
  load: MuscleLoad;
  /** 1 = 200×400 per figure. */
  scale?: number;
  showLabels?: boolean;
  /** Body figure to draw; defaults to the signed-in user's (`useBodyFigure`). */
  figure?: BodyFigure;
}

/** Front + back body figures with the load shaded in the theme accent. */
export function BodyHeatMap({ figure, ...rest }: BodyHeatMapProps) {
  return figure ? (
    <HeatMapFigures {...rest} figure={figure} />
  ) : (
    <UserHeatMapFigures {...rest} />
  );
}

function UserHeatMapFigures(props: Omit<BodyHeatMapProps, 'figure'>) {
  return <HeatMapFigures {...props} figure={useBodyFigure()} />;
}

function HeatMapFigures({
  load,
  scale = 0.5,
  showLabels = true,
  figure: gender,
}: Omit<BodyHeatMapProps, 'figure'> & { figure: BodyFigure }) {
  const { colors } = useTheme();
  const heat = HEAT_OPACITY.map((a) => withAlpha(colors.accent, a));
  const level = new Map(toBodyHighlighter(load).map((h) => [h.slug, h.intensity]));
  // Every region gets an explicit fill: the library's assets carry their own hard-coded greys.
  // The female assets use a subset of the male slugs, so BODY_SLUGS covers both figures.
  const data = BODY_SLUGS.map((slug) => {
    const intensity = level.get(slug);
    return { slug, styles: { fill: intensity ? heat[intensity - 1] : colors.surface2 } };
  });
  const figure = (side: 'front' | 'back') => (
    <View className="items-center gap-1">
      <Body
        data={data}
        side={side}
        gender={gender}
        scale={scale}
        colors={heat}
        defaultFill={colors.surface2}
        border={colors.border}
      />
      {showLabels ? (
        <Text variant="caption" muted>
          {side === 'front' ? 'Front' : 'Back'}
        </Text>
      ) : null}
    </View>
  );
  const top = topMuscles(load, 3)
    .map((m) => MUSCLE_LABELS[m.muscle])
    .join(', ');
  return (
    <View
      className="flex-row justify-center gap-2"
      accessible
      accessibilityRole="image"
      accessibilityLabel={top ? `Muscle heat map. Main targets: ${top}.` : 'Muscle heat map'}
    >
      {figure('front')}
      {figure('back')}
    </View>
  );
}

export type TopMuscle = { muscle: DatasetMuscle; value: number; level: 1 | 2 | 3 };

/** The most loaded muscles, highest first. */
export function topMuscles(load: MuscleLoad, count: number): TopMuscle[] {
  return Object.entries(load)
    .filter((entry): entry is [DatasetMuscle, number] => isDatasetMuscle(entry[0]) && !!entry[1])
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, count)
    .map(([muscle, value]) => ({
      muscle,
      value,
      level: value >= 0.67 ? 3 : value >= 0.34 ? 2 : 1,
    }));
}

/** "Targets" legend: swatch at the muscle's intensity + its label. */
export function MuscleLegend({ load, count = 4 }: { load: MuscleLoad; count?: number }) {
  const { colors } = useTheme();
  const top = topMuscles(load, count);
  if (top.length === 0) {
    return (
      <Text variant="caption" muted>
        Add exercises to see the muscles you&apos;ll work.
      </Text>
    );
  }
  return (
    <View className="gap-1.5">
      <Text variant="caption" className="font-semibold">
        Targets
      </Text>
      {top.map((m) => (
        <View key={m.muscle} className="flex-row items-center gap-2">
          <View
            style={{
              width: 12,
              height: 12,
              borderRadius: 3,
              backgroundColor: withAlpha(colors.accent, HEAT_OPACITY[m.level - 1]),
            }}
          />
          <Text variant="caption">{MUSCLE_LABELS[m.muscle]}</Text>
        </View>
      ))}
    </View>
  );
}
