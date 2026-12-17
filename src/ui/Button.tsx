import { ActivityIndicator, Pressable, type PressableProps } from 'react-native';

import { useTheme } from '../theme/ThemeProvider';
import { Text } from './Text';

/** `danger`: filled, for the final destructive action. `dangerText`: a text-style destructive link. */
export type ButtonVariant = 'primary' | 'ghost' | 'danger' | 'dangerText';

export interface ButtonProps extends Omit<PressableProps, 'children'> {
  label: string;
  variant?: ButtonVariant;
  loading?: boolean;
  className?: string;
}

const CONTAINER: Record<ButtonVariant, string> = {
  primary: 'bg-primary',
  ghost: 'border-[1.5px] border-primary bg-transparent',
  danger: 'bg-danger',
  dangerText: 'bg-transparent',
};

const LABEL: Record<ButtonVariant, string> = {
  primary: 'text-primary-contrast',
  ghost: 'text-primary',
  // Same pair as the danger/surface AA rule in src/theme/__tests__/palettes.test.ts.
  danger: 'text-surface',
  dangerText: 'text-danger',
};

const SPINNER: Record<ButtonVariant, 'primaryContrast' | 'primary' | 'surface' | 'danger'> = {
  primary: 'primaryContrast',
  ghost: 'primary',
  danger: 'surface',
  dangerText: 'danger',
};

export function Button({
  label,
  variant = 'primary',
  loading = false,
  disabled,
  className,
  accessibilityLabel,
  ...rest
}: ButtonProps) {
  const { colors } = useTheme();
  const inactive = !!disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      className={`min-h-[44px] flex-row items-center justify-center gap-2 rounded-pill px-5 py-3 active:opacity-80 ${CONTAINER[variant]} ${disabled ? 'opacity-50' : ''} ${className ?? ''}`}
      {...rest}
    >
      {loading ? <ActivityIndicator size="small" color={colors[SPINNER[variant]]} /> : null}
      <Text className="font-semibold" colorClassName={LABEL[variant]}>
        {label}
      </Text>
    </Pressable>
  );
}
