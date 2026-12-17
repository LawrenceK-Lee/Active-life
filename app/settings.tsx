import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import {
  signOut,
  useCycleEnabled,
  usePartner,
  useProfile,
  useSession,
  useUpdateProfile,
} from '@/data';
import { THEME_FAMILIES, THEME_MODES, THEMES, useThemeStore, type ThemeMeta } from '@/theme';
import { Button, Card, Chip, Screen, Text, Toggle } from '@/ui';
import { MacrosCard } from '@/ui/eat/MacrosCard';
import { ProCard } from '@/ui/settings/ProCard';
import { ProfileGoalsCard } from '@/ui/settings/ProfileGoalsCard';

const TILE = 52;

function ThemeTile({
  theme,
  selected,
  onPress,
}: {
  theme: ThemeMeta;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      testID={`theme-tile-${theme.id}`}
      accessibilityRole="radio"
      accessibilityLabel={`${theme.label} theme`}
      accessibilityState={{ checked: selected, selected }}
      onPress={onPress}
      className="items-center gap-1 active:opacity-80"
    >
      <View
        className={`rounded-[18px] border-2 p-0.5 ${selected ? 'border-text' : 'border-transparent'}`}
      >
        <View className="h-[52px] w-[52px] overflow-hidden rounded-[14px]">
          {/* Swatch colours are the palette's own data (src/theme/palettes.ts), split diagonally. */}
          <Svg width={TILE} height={TILE}>
            <Polygon points={`0,0 ${TILE},0 0,${TILE}`} fill={theme.swatch.primary} />
            <Polygon points={`${TILE},0 ${TILE},${TILE} 0,${TILE}`} fill={theme.swatch.accent} />
          </Svg>
        </View>
      </View>
      <Text variant="caption">{theme.label}</Text>
    </Pressable>
  );
}

function AccountCard() {
  const router = useRouter();
  const { session } = useSession();
  const { data: profile } = useProfile();
  const [error, setError] = useState<string | undefined>();
  return (
    <Card className="gap-2">
      <Text variant="heading">Account</Text>
      {profile?.username ? <Text>@{profile.username}</Text> : null}
      {session?.user.email ? (
        <Text variant="caption" muted>
          {session.user.email}
        </Text>
      ) : null}
      <Pressable
        testID="settings-privacy-row"
        accessibilityRole="link"
        accessibilityLabel="Privacy policy"
        onPress={() => router.push('/privacy')}
        className="min-h-[44px] flex-row items-center gap-3 active:opacity-80"
      >
        <Text className="flex-1 font-semibold">Privacy policy</Text>
        <Text variant="caption" muted>
          ›
        </Text>
      </Pressable>
      <Button
        label="Sign out"
        variant="ghost"
        onPress={() =>
          signOut().catch((e: unknown) =>
            setError(e instanceof Error ? e.message : "Couldn't sign out."),
          )
        }
      />
      {error ? (
        <Text variant="caption" colorClassName="text-danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      <Button
        testID="settings-delete-account"
        label="Delete account"
        variant="dangerText"
        onPress={() => router.push('/delete-account')}
      />
    </Card>
  );
}

function SettingRow({
  title,
  caption,
  children,
}: {
  title: string;
  caption?: string;
  children: ReactNode;
}) {
  return (
    <View className="flex-row items-center gap-3">
      <View className="flex-1 gap-0.5">
        <Text className="font-semibold">{title}</Text>
        {caption ? (
          <Text variant="caption" muted>
            {caption}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function CyclePartnerCard() {
  const router = useRouter();
  const cycleEnabled = useCycleEnabled();
  const { data: profile } = useProfile();
  const { data: partner } = usePartner();
  const partnerLabel = partner ? `@${partner.username ?? 'partner'}` : 'Not linked';
  // One mutation per toggle, so each shows its own pending value while saving.
  const cycleUpdate = useUpdateProfile();
  const partnerUpdate = useUpdateProfile();
  const cycleValue = cycleUpdate.isPending
    ? (cycleUpdate.variables.cycle_tracking ?? cycleEnabled)
    : cycleEnabled;
  const showPartner = profile?.show_partner_cycle ?? false;
  const partnerValue = partnerUpdate.isPending
    ? (partnerUpdate.variables.show_partner_cycle ?? showPartner)
    : showPartner;
  const error = cycleUpdate.error?.message ?? partnerUpdate.error?.message;

  return (
    <Card className="gap-3">
      <Text variant="heading">Cycle & partner</Text>
      <SettingRow
        title="Cycle tracking"
        caption="Off hides the Cycle tab and all period info. Your data is kept."
      >
        {/* Turning tracking off only flips the profile flag: cycle_days are never deleted. */}
        <Toggle
          testID="toggle-cycle-tracking"
          accessibilityLabel="Cycle tracking"
          value={cycleValue}
          onValueChange={(v) => cycleUpdate.mutate({ cycle_tracking: v })}
        />
      </SettingRow>
      <SettingRow title="Show partner's cycle" caption="Your partner's phase card on Today">
        <Toggle
          testID="toggle-show-partner-cycle"
          accessibilityLabel="Show partner's cycle"
          value={partnerValue}
          onValueChange={(v) => partnerUpdate.mutate({ show_partner_cycle: v })}
        />
      </SettingRow>
      <Pressable
        testID="settings-partner-row"
        accessibilityRole="link"
        accessibilityLabel={`Partner, ${partnerLabel}`}
        onPress={() => router.push('/partner')}
        className="min-h-[44px] flex-row items-center gap-3 active:opacity-80"
      >
        <Text className="flex-1 font-semibold">Partner</Text>
        <Text variant="caption" muted>
          {partnerLabel} ›
        </Text>
      </Pressable>
      {error ? (
        <Text variant="caption" colorClassName="text-danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </Card>
  );
}

export default function SettingsScreen() {
  const themeId = useThemeStore((s) => s.themeId);
  const mode = useThemeStore((s) => s.mode);
  const setThemeId = useThemeStore((s) => s.setThemeId);
  const setMode = useThemeStore((s) => s.setMode);

  return (
    <Screen scroll>
      <Card className="gap-3">
        <Text variant="heading">Theme</Text>
        <View accessibilityRole="radiogroup" className="gap-3">
          {THEME_FAMILIES.map((family) => (
            <View key={family.id} className="gap-1.5">
              <Text variant="caption" muted>
                {family.label}
              </Text>
              <View className="flex-row flex-wrap gap-3">
                {THEMES.filter((t) => t.family === family.id).map((t) => (
                  <ThemeTile
                    key={t.id}
                    theme={t}
                    selected={t.id === themeId}
                    onPress={() => setThemeId(t.id)}
                  />
                ))}
              </View>
            </View>
          ))}
        </View>
        <View className="flex-row flex-wrap gap-1.5">
          {THEME_MODES.map((m) => (
            <Chip
              key={m.id}
              label={m.label}
              selected={m.id === mode}
              onPress={() => setMode(m.id)}
            />
          ))}
        </View>
      </Card>

      <AccountCard />

      <ProCard />

      <CyclePartnerCard />

      <ProfileGoalsCard />

      <MacrosCard />
    </Screen>
  );
}
