import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

import { checkPassword } from '../domain/password';
import { useTheme } from '../theme/ThemeProvider';
import { Text } from './Text';

export interface PasswordChecklistProps {
  password: string;
}

/** Live list of the sign-up password rules; each row flips to a check when met. */
export function PasswordChecklist({ password }: PasswordChecklistProps) {
  const { colors } = useTheme();
  const { rules } = checkPassword(password);
  return (
    <View className="gap-1">
      {rules.map((rule) => (
        <View
          key={rule.id}
          className="flex-row items-center gap-1.5"
          accessible
          accessibilityLabel={`${rule.label}, ${rule.met ? 'met' : 'not met'}`}
        >
          <Ionicons
            name={rule.met ? 'checkmark-circle' : 'ellipse-outline'}
            size={14}
            color={rule.met ? colors.success : colors.textMuted}
          />
          <Text variant="caption" muted={!rule.met}>
            {rule.label}
          </Text>
        </View>
      ))}
    </View>
  );
}
