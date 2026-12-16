import { Link } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { signUpWithPassword } from '@/data';
import { Button, Card, Input, Screen, Text } from '@/ui';

const MIN_PASSWORD = 6;

export default function SignUpScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [checkEmail, setCheckEmail] = useState(false);

  const emailOk = /\S+@\S+\.\S+/.test(email.trim());
  const passwordError =
    password.length > 0 && password.length < MIN_PASSWORD
      ? `At least ${MIN_PASSWORD} characters`
      : undefined;

  const submit = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const signedIn = await signUpWithPassword(email, password);
      // With a session the gate moves on by itself; otherwise the email needs confirming.
      if (!signedIn) setCheckEmail(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen scroll edges={['top', 'bottom', 'left', 'right']} className="pt-10">
      <Text variant="title">Create an account</Text>
      <Card className="gap-3">
        {checkEmail ? (
          <Text>Check your email to confirm your account, then sign in.</Text>
        ) : (
          <>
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
              autoComplete="new-password"
              textContentType="newPassword"
              error={passwordError}
            />
            <Button
              label="Sign up"
              loading={busy}
              disabled={!emailOk || password.length < MIN_PASSWORD}
              onPress={submit}
            />
          </>
        )}
        {error ? (
          <Text variant="caption" colorClassName="text-danger" accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
      </Card>

      <View className="flex-row justify-center gap-1">
        <Text variant="caption" muted>
          Already have an account?
        </Text>
        <Link href="/sign-in" replace>
          <Text variant="caption" colorClassName="text-primary" className="font-semibold">
            Sign in
          </Text>
        </Link>
      </View>
    </Screen>
  );
}
