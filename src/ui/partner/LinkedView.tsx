import { View } from 'react-native';

import {
  useCycleEnabled,
  usePartnerLinkedSince,
  useProfile,
  useUnlink,
  useUpdateProfile,
  type Partner,
} from '@/data';

import { Button } from '../Button';
import { Card } from '../Card';
import { Text } from '../Text';
import { Toggle } from '../Toggle';
import { confirmAction } from '../train/confirm';
import { longDate } from './format';
import { PartnerCycleCard } from './PartnerCycleCard';

function ShareRow({
  title,
  caption,
  value,
  disabled,
  onChange,
  testID,
}: {
  title: string;
  caption?: string;
  value: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
  testID: string;
}) {
  return (
    <View className="flex-row items-center gap-3">
      <View className="flex-1 gap-0.5">
        <Text className={`font-semibold ${disabled ? 'opacity-60' : ''}`}>{title}</Text>
        {caption ? (
          <Text variant="caption" muted>
            {caption}
          </Text>
        ) : null}
      </View>
      <Toggle
        testID={testID}
        accessibilityLabel={title}
        value={value}
        disabled={disabled}
        onValueChange={onChange}
      />
    </View>
  );
}

/** Partner screen content while linked: who, what I share, what they share, unlink. */
export function LinkedView({ partner }: { partner: Partner }) {
  const { data: profile } = useProfile();
  const cycleEnabled = useCycleEnabled();
  const linkedSince = usePartnerLinkedSince();
  // One mutation per toggle, so each shows its own pending value while saving.
  const cycleUpdate = useUpdateProfile();
  const recipesUpdate = useUpdateProfile();
  const unlink = useUnlink();

  const shareCycle = profile?.share_cycle ?? false;
  const shareRecipes = profile?.share_recipes ?? false;
  const cycleValue = cycleUpdate.isPending
    ? (cycleUpdate.variables?.share_cycle ?? shareCycle)
    : shareCycle;
  const recipesValue = recipesUpdate.isPending
    ? (recipesUpdate.variables?.share_recipes ?? shareRecipes)
    : shareRecipes;
  const error = cycleUpdate.error?.message ?? recipesUpdate.error?.message ?? unlink.error?.message;

  const name = partner.username ? `@${partner.username}` : 'your partner';
  const theirCycle = partner.share_cycle && partner.cycle_tracking;

  const onUnlink = async () => {
    const ok = await confirmAction({
      title: `Unlink from ${name}?`,
      message: 'You will stop seeing each other’s cycle and recipes. You can link again later.',
      confirmLabel: 'Unlink',
      destructive: true,
    });
    if (ok) unlink.mutate();
  };

  return (
    <>
      <Card className="gap-1" testID="partner-card">
        <Text variant="heading">{name}</Text>
        {partner.display_name ? <Text>{partner.display_name}</Text> : null}
        {linkedSince.data ? (
          <Text variant="caption" muted>
            Linked since {longDate(linkedSince.data)}
          </Text>
        ) : null}
      </Card>

      <PartnerCycleCard />

      <Card className="gap-3">
        <Text variant="heading">What you share</Text>
        <ShareRow
          testID="toggle-share-cycle"
          title="Share my cycle"
          caption={
            cycleEnabled
              ? `${name} sees your phase and predictions`
              : 'Paused while cycle tracking is off'
          }
          value={cycleEnabled && cycleValue}
          disabled={!cycleEnabled}
          onChange={(v) => cycleUpdate.mutate({ share_cycle: v })}
        />
        <ShareRow
          testID="toggle-share-recipes"
          title="Share my recipes"
          caption={`${name} can view your recipes, not edit them`}
          value={recipesValue}
          onChange={(v) => recipesUpdate.mutate({ share_recipes: v })}
        />
        <Text variant="caption" muted testID="partner-shares-line">
          What they share with you: cycle {theirCycle ? 'yes' : 'no'} · recipes{' '}
          {partner.share_recipes ? 'yes' : 'no'}
        </Text>
      </Card>

      {error ? (
        <Text variant="caption" colorClassName="text-danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}

      <Button
        label="Unlink"
        variant="ghost"
        onPress={() => void onUnlink()}
        loading={unlink.isPending}
      />
    </>
  );
}
