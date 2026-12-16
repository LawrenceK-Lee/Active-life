import { Button } from './Button';
import { Input } from './Input';
import { Text } from './Text';

export interface CodeEntryProps {
  /** Muted line above the field, e.g. "We sent a 6-digit code to …". */
  message: string;
  code: string;
  /** Receives the digits only, at most 6. */
  onChangeCode: (code: string) => void;
  submitLabel: string;
  onSubmit: () => void;
  secondaryLabel: string;
  onSecondary: () => void;
  busy?: boolean;
  secondaryDisabled?: boolean;
}

/** 6-digit email code field with a primary submit and a secondary (ghost) action. */
export function CodeEntry({
  message,
  code,
  onChangeCode,
  submitLabel,
  onSubmit,
  secondaryLabel,
  onSecondary,
  busy = false,
  secondaryDisabled = false,
}: CodeEntryProps) {
  return (
    <>
      <Text variant="caption" muted>
        {message}
      </Text>
      <Input
        label="6-digit code"
        value={code}
        onChangeText={(t) => onChangeCode(t.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={6}
      />
      <Button label={submitLabel} loading={busy} disabled={code.length !== 6} onPress={onSubmit} />
      <Button
        label={secondaryLabel}
        variant="ghost"
        disabled={secondaryDisabled}
        onPress={onSecondary}
      />
    </>
  );
}
