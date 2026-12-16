import { TextInput, View, type TextInputProps } from 'react-native';

import { useTheme } from '../theme/ThemeProvider';
import { Text } from './Text';

export interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  success?: string;
  className?: string;
}

export function Input({
  label,
  error,
  success,
  className,
  accessibilityLabel,
  ...rest
}: InputProps) {
  const { colors } = useTheme();
  const border = error ? 'border-danger' : success ? 'border-success' : 'border-border';
  const message = error ?? success;
  return (
    <View className="gap-1.5">
      {label ? (
        <Text variant="caption" className="font-semibold">
          {label}
        </Text>
      ) : null}
      <TextInput
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityHint={message}
        aria-invalid={!!error}
        placeholderTextColor={colors.textMuted}
        className={`min-h-[44px] rounded-input border-[1.5px] bg-surface px-3 py-3 text-body text-text ${border} ${className ?? ''}`}
        {...rest}
      />
      {message ? (
        <Text
          variant="caption"
          accessibilityLiveRegion="polite"
          colorClassName={error ? 'text-danger' : 'text-success'}
        >
          {message}
        </Text>
      ) : null}
    </View>
  );
}
