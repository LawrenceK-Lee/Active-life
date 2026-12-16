import { useState } from 'react';
import { View } from 'react-native';

import { signOut, useSetUsername, useUsernameAvailable } from '@/data';
import { Button, Input, Screen, Text } from '@/ui';

export default function CreateUsernameScreen() {
  const [name, setName] = useState('');
  const availability = useUsernameAvailable(name);
  const save = useSetUsername();

  const { status } = availability;
  const error =
    status === 'invalid'
      ? availability.message
      : status === 'taken'
        ? 'Taken'
        : status === 'error'
          ? "Couldn't check right now. Try again."
          : undefined;
  const success = status === 'available' ? '✓ Available' : undefined;

  return (
    <Screen edges={['top', 'bottom', 'left', 'right']} className="gap-4 pt-10">
      <Text variant="title">Pick a username</Text>
      <Text muted>
        This is how your partner finds you and how your recipes are labelled. You can&apos;t skip
        this step.
      </Text>

      <View className="gap-1.5">
        <Input
          accessibilityLabel="Username"
          testID="username-input"
          // The @ is display-only: it is stripped before checking and saving.
          value={`@${name}`}
          onChangeText={(text) => setName(text.replace(/^@+/, ''))}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username"
          maxLength={21}
          error={error}
          success={success}
        />
        {status === 'checking' ? (
          <Text variant="caption" muted accessibilityLiveRegion="polite">
            Checking…
          </Text>
        ) : null}
      </View>

      <Text variant="caption" muted>
        3–20 characters · letters, numbers, _ and .
      </Text>

      <View className="flex-1" />

      {save.error ? (
        <Text variant="caption" colorClassName="text-danger" accessibilityLiveRegion="polite">
          {save.error.message}
        </Text>
      ) : null}
      <Button
        label="Continue"
        disabled={status !== 'available'}
        loading={save.isPending}
        onPress={() => availability.value && save.mutate(availability.value)}
      />
      <Button label="Sign out" variant="ghost" onPress={() => void signOut().catch(() => {})} />
    </Screen>
  );
}
