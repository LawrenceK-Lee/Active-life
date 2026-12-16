import { Link } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { sendEmailCode, signInWithPassword, verifyEmailCode } from '@/data';
import { Button, Card, Input, Screen, Text } from '@/ui';

type Mode = 'password' | 'code';

export default function SignInScreen() {
  const [mode, setMode] = useState<Mode>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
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

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(undefined);
    setCode('');
    setCodeSentTo(null);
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
          editable={!codeSentTo}
        />

        {mode === 'password' ? (
          <>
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
          </>
        ) : codeSentTo ? (
          <>
            <Text variant="caption" muted>
              We emailed a 6-digit code to {codeSentTo}.
            </Text>
            <Input
              label="6-digit code"
              value={code}
              onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              maxLength={6}
            />
            <Button
              label="Verify"
              loading={busy}
              disabled={code.length !== 6}
              onPress={() => run(() => verifyEmailCode(codeSentTo, code))}
            />
            <Button
              label="Use a different email"
              variant="ghost"
              onPress={() => switchMode('code')}
            />
          </>
        ) : (
          <Button
            label="Send code"
            loading={busy}
            disabled={!emailOk}
            onPress={() =>
              run(async () => {
                await sendEmailCode(email);
                setCodeSentTo(email.trim());
              })
            }
          />
        )}

        {error ? (
          <Text variant="caption" colorClassName="text-danger" accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
      </Card>

      <Button
        label={mode === 'password' ? 'Email me a code instead' : 'Use a password instead'}
        variant="ghost"
        onPress={() => switchMode(mode === 'password' ? 'code' : 'password')}
      />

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
