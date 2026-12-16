import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme } from '../../theme/ThemeProvider';
import { Text } from '../Text';

export interface PhaseRingProps {
  /** Today's cycle day (1-based); may exceed cycleLength when the period is late. */
  cycleDay: number;
  cycleLength: number;
  periodLength: number;
  /** Hide the fertile arc (e.g. while late). */
  showFertile?: boolean;
  size?: number;
}

const STROKE = 12;

/** Point on the circle at `frac` of a full turn, starting at 12 o'clock, clockwise. */
function point(c: number, r: number, frac: number): [number, number] {
  const a = 2 * Math.PI * frac - Math.PI / 2;
  return [c + r * Math.cos(a), c + r * Math.sin(a)];
}

function arcPath(c: number, r: number, from: number, to: number): string {
  const [x0, y0] = point(c, r, from);
  const [x1, y1] = point(c, r, to);
  const large = to - from > 0.5 ? 1 : 0;
  return `M ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1}`;
}

/** Donut of the cycle: period arc, fertile-window arc and a marker for today. */
export function PhaseRing({
  cycleDay,
  cycleLength,
  periodLength,
  showFertile = true,
  size = 112,
}: PhaseRingProps) {
  // SVG can't take className, so it reads raw theme colours.
  const { colors } = useTheme();
  const L = Math.max(1, cycleLength);
  const c = size / 2;
  const r = (size - STROKE) / 2 - 2;
  const periodEnd = Math.min(periodLength, L) / L;
  // Fertile window = ovulation − 5 … ovulation + 1, ovulation on cycle day L − 13.
  const fertileFrom = Math.max(periodEnd, (L - 19) / L);
  const fertileTo = Math.max(fertileFrom, (L - 12) / L);
  const markerFrac = (Math.min(Math.max(cycleDay, 1), L) - 0.5) / L;
  const [mx, my] = point(c, r, markerFrac);

  return (
    <View
      style={{ width: size, height: size }}
      accessible
      accessibilityLabel={`Cycle day ${cycleDay} of about ${cycleLength}`}
    >
      <Svg width={size} height={size}>
        <Circle cx={c} cy={c} r={r} stroke={colors.surface2} strokeWidth={STROKE} fill="none" />
        <Path
          d={arcPath(c, r, 0, periodEnd)}
          stroke={colors.period}
          strokeWidth={STROKE}
          fill="none"
        />
        {showFertile && fertileTo > fertileFrom ? (
          <Path
            d={arcPath(c, r, fertileFrom, fertileTo)}
            stroke={colors.fertile}
            strokeWidth={STROKE}
            fill="none"
          />
        ) : null}
        <Circle
          cx={mx}
          cy={my}
          r={STROKE / 2 + 2}
          fill={colors.text}
          stroke={colors.surface}
          strokeWidth={3}
        />
      </Svg>
      <View
        pointerEvents="none"
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        className="items-center justify-center"
      >
        <Text variant="title">{cycleDay}</Text>
        <Text variant="caption" muted>
          of ~{cycleLength}
        </Text>
      </View>
    </View>
  );
}
