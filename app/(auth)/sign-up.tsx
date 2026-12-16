import { Link } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { resendSignUpCode, signUpWithPassword, verifySignUpCode } from '@/data';
import { Button, Card, CodeEntry, Input, Screen, Text } from '@/ui';

const MIN_PASSWORD = 6;

export default function SignUpScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  // The email the confirmation code went to (set when sign-up returns no session).
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');

  const emailOk = /\S+@\S+\.\S+/.test(email.trim());
  const passwordError =
    password.length > 0 && password.length < MIN_PASSWORD
      ? `At least ${MIN_PASSWORD} characters`
      : undefined;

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

  const submit = () =>
    run(async () => {
      const signedIn = await signUpWithPassword(email, password);
      // With a session the gate moves on by itself; otherwise the email holds a code to confirm.
      if (!signedIn) setCodeSentTo(email.trim());
    });

  return (
    <Screen scroll edges={['top', 'bottom', 'left', 'right']} className="pt-10">
      <Text variant="title">Create an account</Text>
      <Card className="gap-3">
        {codeSentTo ? (
          <>
            <Text variant="heading">Check your email</Text>
            <CodeEntry
              message={`We sent a 6-digit code to ${codeSentTo}.`}
              code={code}
              onChangeCode={setCode}
              submitLabel="Confirm"
              busy={busy}
              // On success the session starts and the gates route to Create username.
              onSubmit={() => run(() => verifySignUpCode(codeSentTo, code))}
              secondaryLabel="Resend code"
              secondaryDisabled={busy}
              onSecondary={() => run(() => resendSignUpCode(codeSentTo))}
            />
          </>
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
