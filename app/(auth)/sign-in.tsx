import { Link } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { signInWithPassword } from '@/data';
import { Button, Card, Input, Screen, Text } from '@/ui';

export default function SignInScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(undefined);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const emailOk = /\S+@\S+\.\S+/.test(email.trim());

  return (
    <Screen scroll edges={['top', 'bottom', 'left', 'right']} className="pt-10">
      <Text variant="title">Sign in</Text>
      <Card className="gap-3">
        <Input
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
        />
        <Input
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="password"
          textContentType="password"
        />
        <Button
          label="Sign in"
          loading={busy}
          disabled={!emailOk || password.length === 0}
          onPress={() => run(() => signInWithPassword(email, password))}
        />
        {error ? (
          <Text variant="caption" colorClassName="text-danger" accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
      </Card>

      <View className="flex-row justify-center gap-1">
        <Text variant="caption" muted>
          New here?
        </Text>
        <Link href="/sign-up" replace>
          <Text variant="caption" colorClassName="text-primary" className="font-semibold">
            Create an account
          </Text>
        </Link>
      </View>
    </Screen>
  );
}
