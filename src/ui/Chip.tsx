import { Pressable, type PressableProps } from 'react-native';

import { Text } from './Text';

export interface ChipProps extends Omit<PressableProps, 'children'> {
  label: string;
  selected?: boolean;
  className?: string;
}

export function Chip({
  label,
  selected = false,
  disabled,
  className,
  accessibilityLabel,
  ...rest
}: ChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected, disabled: !!disabled }}
      disabled={disabled}
      hitSlop={8}
      className={`min-h-[32px] items-center justify-center rounded-pill px-3 py-1.5 active:opacity-80 ${selected ? 'bg-primary' : 'bg-surface-2'} ${disabled ? 'opacity-50' : ''} ${className ?? ''}`}
      {...rest}
    >
      <Text
        variant="caption"
        className={selected ? 'font-semibold' : ''}
        colorClassName={selected ? 'text-primary-contrast' : undefined}
      >
        {label}
      </Text>
    </Pressable>
  );
}
