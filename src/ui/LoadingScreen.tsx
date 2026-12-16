import { ActivityIndicator, View } from 'react-native';

import { useTheme } from '../theme/ThemeProvider';

/** Full-screen themed spinner, shown while the session or profile loads. */
export function LoadingScreen() {
  // ActivityIndicator can't take className for its colour, so it reads the raw theme colour.
  const { colors } = useTheme();
  return (
    <View className="flex-1 items-center justify-center bg-bg" testID="loading-screen">
      <ActivityIndicator size="large" color={colors.primary} accessibilityLabel="Loading" />
    </View>
  );
}
