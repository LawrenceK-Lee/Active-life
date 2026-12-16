import { Redirect, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';

import { useOnboardingStepAllowed, useOnboardingStore } from '@/data';
import { ONBOARDING_STEP_COUNT } from '@/domain/account';
import {
  PINNED_COUNTRIES,
  PINNED_COUNTRY_CODES,
  searchCountries,
  type Country,
} from '@/domain/countries';
import { Input, OnboardingStep, Text } from '@/ui';

type Row =
  | { kind: 'caption'; key: string; label: string }
  | { kind: 'country'; key: string; country: Country };

const PINNED = new Set<string>(PINNED_COUNTRY_CODES);

function CountryRow({
  country,
  selected,
  onPress,
}: {
  country: Country;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, selected }}
      accessibilityLabel={country.name}
      onPress={onPress}
      className={`min-h-[44px] flex-row items-center justify-between rounded-input px-3 py-2 active:opacity-80 ${selected ? 'bg-primary' : ''}`}
    >
      <Text colorClassName={selected ? 'text-primary-contrast' : undefined}>{country.name}</Text>
      <Text
        variant="caption"
        colorClassName={selected ? 'text-primary-contrast' : 'text-text-muted'}
      >
        {country.code}
      </Text>
    </Pressable>
  );
}

export default function CountryStep() {
  const value = useOnboardingStore((s) => s.country);
  const set = useOnboardingStore((s) => s.setCountry);
  const [query, setQuery] = useState('');

  const rows = useMemo<Row[]>(() => {
    if (query.trim()) {
      return searchCountries(query).map((c) => ({ kind: 'country', key: c.code, country: c }));
    }
    return [
      { kind: 'caption', key: 'pinned', label: 'Best nutrition data' },
      ...PINNED_COUNTRIES.map((c): Row => ({ kind: 'country', key: `p-${c.code}`, country: c })),
      { kind: 'caption', key: 'all', label: 'All countries' },
      ...searchCountries('')
        .filter((c) => !PINNED.has(c.code))
        .map((c): Row => ({ kind: 'country', key: c.code, country: c })),
    ];
  }, [query]);

  const allowed = useOnboardingStepAllowed(2);
  // Earlier answers missing (e.g. after a reload): start again at step 1.
  if (!allowed) return <Redirect href="/cycle-tracking" />;

  return (
    <OnboardingStep
      step={2}
      total={ONBOARDING_STEP_COUNT}
      title="Country"
      description="Used for food data and seasons."
      scroll={false}
      nextDisabled={!value}
      onBack={() => router.back()}
      onNext={() => router.push('/diet')}
    >
      <Input
        accessibilityLabel="Search countries"
        placeholder="Search countries"
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
      />
      <FlatList
        className="flex-1"
        data={rows}
        keyExtractor={(r) => r.key}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <Text variant="caption" muted>
            No matches.
          </Text>
        }
        renderItem={({ item }) =>
          item.kind === 'caption' ? (
            <View className="pb-1 pt-2">
              <Text variant="caption" muted className="font-semibold">
                {item.label}
              </Text>
            </View>
          ) : (
            <CountryRow
              country={item.country}
              selected={item.country.code === value}
              onPress={() => set(item.country.code)}
            />
          )
        }
      />
    </OnboardingStep>
  );
}
