import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';

import { Button } from './Button';
import { Screen } from './Screen';
import { Text } from './Text';

export interface OnboardingStepProps {
  step: number;
  total: number;
  title: string;
  description?: string;
  children: ReactNode;
  onBack?: () => void;
  onNext: () => void;
  nextLabel?: string;
  nextDisabled?: boolean;
  loading?: boolean;
  /** Error shown above the buttons (e.g. a failed save). */
  error?: string;
  /** Wrap the body in a ScrollView. Default true; pass false when the body scrolls itself. */
  scroll?: boolean;
}

/** One onboarding step: progress caption, title, body, then Back / Next. */
export function OnboardingStep({
  step,
  total,
  title,
  description,
  children,
  onBack,
  onNext,
  nextLabel = 'Next',
  nextDisabled,
  loading,
  error,
  scroll = true,
}: OnboardingStepProps) {
  const footer = (
    <View className="gap-2">
      {error ? (
        <Text variant="caption" colorClassName="text-danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      <View className="flex-row gap-3">
        {onBack ? (
          <Button label="Back" variant="ghost" onPress={onBack} className="flex-1" />
        ) : null}
        <Button
          label={nextLabel}
          onPress={onNext}
          disabled={nextDisabled}
          loading={loading}
          className="flex-1"
        />
      </View>
    </View>
  );
  const header = (
    <View className="gap-2">
      <Text variant="caption" muted>
        Step {step} of {total}
      </Text>
      <Text variant="title">{title}</Text>
      {description ? <Text muted>{description}</Text> : null}
    </View>
  );

  return (
    <Screen edges={['top', 'bottom', 'left', 'right']}>
      {header}
      {scroll ? (
        <ScrollView
          className="flex-1"
          contentContainerClassName="gap-3"
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View className="flex-1 gap-3">{children}</View>
      )}
      {footer}
    </Screen>
  );
}
