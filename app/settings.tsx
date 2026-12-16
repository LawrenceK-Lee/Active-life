import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import { signOut, useProfile, useSession } from '@/data';
import { THEME_MODES, THEMES, useThemeStore, type ThemeMeta } from '@/theme';
import { Button, Card, Chip, Screen, Text } from '@/ui';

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
        <View accessibilityRole="radiogroup" className="flex-row gap-3">
          {THEMES.map((t) => (
            <ThemeTile
              key={t.id}
              theme={t}
              selected={t.id === themeId}
              onPress={() => setThemeId(t.id)}
            />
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

      {/* Placeholder: cycle tracking, partner's cycle and partner settings arrive in tasks 6/15. */}
      <Card className="gap-1">
        <Text variant="heading">Cycle & partner</Text>
        <Text variant="caption" muted>
          Coming soon.
        </Text>
      </Card>

      {/* Placeholder: macros settings arrive in task 4+. */}
      <Card className="gap-1">
        <Text variant="heading">Macros</Text>
        <Text variant="caption" muted>
          Coming soon.
        </Text>
      </Card>
    </Screen>
  );
}
