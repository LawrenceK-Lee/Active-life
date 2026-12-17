import { useState } from 'react';
import { Platform, View } from 'react-native';

import { useProStatus, useRedeemAccessCode } from '@/data/entitlements';
import { isAccessCodeShape, normaliseAccessCode, type ProStatus } from '@/domain/pro';

import { Button } from '../Button';
import { Card } from '../Card';
import { Input } from '../Input';
import { Text } from '../Text';

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function proStatusText(status: ProStatus): string {
  if (!status.active) return 'Free plan';
  const how =
    status.source === 'store'
      ? 'Subscribed'
      : status.source === 'comp'
        ? 'Complimentary access'
        : 'Access code';
  return status.expiresAt ? `${how}, until ${formatDate(status.expiresAt)}` : `${how}, no end date`;
}

/**
 * Settings → Active Life Pro: current plan and access-code redemption.
 * Codes are offered on the web app only: App Store (guideline 3.1.1) and Play rules don't allow
 * unlocking features in the native apps except through their own billing and offer codes.
 * Complimentary access granted by username (grant_comp_access) shows on every platform.
 */
export function ProCard({ allowCodes = Platform.OS === 'web' }: { allowCodes?: boolean }) {
  const { status, isPending } = useProStatus();
  const redeem = useRedeemAccessCode();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const submit = () => {
    setDone(null);
    const normalised = normaliseAccessCode(code);
    if (!isAccessCodeShape(normalised)) {
      setError('Codes are 6–32 letters, numbers or dashes.');
      return;
    }
    setError(null);
    redeem.mutate(normalised, {
      onSuccess: (ends) => {
        setCode('');
        setDone(ends ? `Pro is on until ${formatDate(ends)}.` : 'Pro is on. Enjoy!');
      },
      onError: (e) => setError(e.message),
    });
  };

  return (
    <Card className="gap-3">
      <Text variant="heading">Active Life Pro</Text>
      <Text testID="pro-status" colorClassName={status.active ? 'text-success' : 'text-text'}>
        {isPending ? 'Checking…' : proStatusText(status)}
      </Text>
      {!status.active && allowCodes ? (
        <View className="gap-2">
          <Input
            label="Have an access code?"
            value={code}
            onChangeText={setCode}
            autoCapitalize="characters"
            autoCorrect={false}
            placeholder="e.g. FRIENDS-2027"
            onSubmitEditing={submit}
          />
          <Button
            label="Redeem"
            variant="ghost"
            onPress={submit}
            loading={redeem.isPending}
            disabled={code.trim() === ''}
          />
        </View>
      ) : null}
      {done ? (
        <Text variant="caption" colorClassName="text-success" accessibilityLiveRegion="polite">
          {done}
        </Text>
      ) : null}
      {error ? (
        <Text variant="caption" colorClassName="text-danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </Card>
  );
}
