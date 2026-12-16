import { ActivityIndicator, Pressable, type PressableProps } from 'react-native';

import { useTheme } from '../theme/ThemeProvider';
import { Text } from './Text';

export type ButtonVariant = 'primary' | 'ghost';

export interface ButtonProps extends Omit<PressableProps, 'children'> {
  label: string;
  variant?: ButtonVariant;
  loading?: boolean;
  className?: string;
}

const CONTAINER: Record<ButtonVariant, string> = {
  primary: 'bg-primary',
  ghost: 'border-[1.5px] border-primary bg-transparent',
};

const LABEL: Record<ButtonVariant, string> = {
  primary: 'text-primary-contrast',
  ghost: 'text-primary',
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
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === 'primary' ? colors.primaryContrast : colors.primary}
        />
      ) : null}
      <Text className="font-semibold" colorClassName={LABEL[variant]}>
        {label}
      </Text>
    </Pressable>
  );
}
