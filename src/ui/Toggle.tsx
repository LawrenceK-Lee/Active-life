import { Switch, type SwitchProps } from 'react-native';

import { useTheme } from '../theme/ThemeProvider';

export interface ToggleProps {
  value: boolean;
  onValueChange: (value: boolean) => void;
  /** Spoken label; required because a bare switch has no visible text of its own. */
  accessibilityLabel: string;
  disabled?: boolean;
  testID?: string;
}

export function Toggle({
  value,
  onValueChange,
  accessibilityLabel,
  disabled,
  testID,
}: ToggleProps) {
  // Switch can't take className for its track/thumb, so it reads raw theme colours.
  const { colors } = useTheme();
  return (
    <Switch
      testID={testID}
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      trackColor={{ false: colors.border, true: colors.primary }}
      thumbColor={colors.surface}
      ios_backgroundColor={colors.border}
      // react-native-web colours the "on" thumb with its own default teal unless told otherwise.
      {...({ activeThumbColor: colors.surface } as Partial<SwitchProps>)}
    />
  );
}
