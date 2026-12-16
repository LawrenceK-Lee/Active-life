import { useState } from 'react';
import { Platform, TextInput, View, type TextInputProps, type TextStyle } from 'react-native';

import { useTheme } from '../theme/ThemeProvider';
import { Text } from './Text';

// react-native-web accepts outlineStyle 'none'; RN's TextStyle type only lists solid/dotted/dashed.
const WEB_NO_OUTLINE =
  Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : undefined;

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
  onFocus,
  onBlur,
  style,
  ...rest
}: InputProps) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  // Error/success colours win over focus so the status stays visible while typing.
  const border = error
    ? 'border-danger'
    : success
      ? 'border-success'
      : focused
        ? 'border-primary'
        : 'border-border';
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
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        // The border shows focus, so the browser's default outline is removed (web only).
        style={[WEB_NO_OUTLINE, style]}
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
