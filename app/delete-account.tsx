import { useRouter } from 'expo-router';
import { useState } from 'react';

import { useDeleteAccount, useProfile } from '@/data';
import { deleteConfirmationMatches } from '@/domain/account';
import { Button, Card, Input, Screen, Text } from '@/ui';

/**
 * Settings → Account → Delete account. Typing the username enables the button; on success the
 * account is gone, local data is cleared and the user is signed out (the gates show sign-in).
 * On failure nothing is signed out and the message shows inline.
 */
export default function DeleteAccountScreen() {
  const router = useRouter();
  const { data: profile } = useProfile();
  const remove = useDeleteAccount();
  const [typed, setTyped] = useState('');
  const matches = deleteConfirmationMatches(typed, profile?.username);
  const running = remove.isPending;

  return (
    <Screen scroll>
      <Card className="gap-3">
        <Text variant="title">Delete your account</Text>
        <Text>
          This permanently deletes your profile, cycle logs, workouts and routines, recipes and
          photos, meal plans, and partner link.
        </Text>
        <Text className="font-semibold">This can&apos;t be undone.</Text>
        <Input
          testID="delete-account-username"
          label="Type your username to confirm"
          value={typed}
          onChangeText={setTyped}
          placeholder={profile?.username ?? undefined}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          editable={!running}
        />
        <Button
          label="Delete my account"
          variant="danger"
          disabled={!matches || running}
          loading={running}
          onPress={() => remove.mutate()}
        />
        <Button label="Cancel" variant="ghost" disabled={running} onPress={() => router.back()} />
        {remove.error ? (
          <Text variant="caption" colorClassName="text-danger" accessibilityLiveRegion="polite">
            {remove.error.message}
          </Text>
        ) : null}
      </Card>
    </Screen>
  );
}
