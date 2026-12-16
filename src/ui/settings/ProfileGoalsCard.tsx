import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { useProfile, useUpdateProfile, type Profile } from '@/data';
import {
  ACTIVITY_LEVELS,
  DIET_FLAGS,
  GOALS,
  SEX_OPTIONS,
  TRAINING_DAYS,
  profileGoalsForm,
  profileGoalsPatch,
  type ProfileGoalsForm,
} from '@/domain/account';
import { countryName, searchCountries } from '@/domain/countries';

import { Button } from '../Button';
import { Card } from '../Card';
import { Chip } from '../Chip';
import { Input } from '../Input';
import { Text } from '../Text';

const MAX_COUNTRY_RESULTS = 6;

function Field({
  label,
  caption,
  children,
}: {
  label: string;
  caption?: string;
  children: ReactNode;
}) {
  return (
    <View className="gap-1.5">
      <Text className="font-semibold">{label}</Text>
      {children}
      {caption ? (
        <Text variant="caption" muted>
          {caption}
        </Text>
      ) : null}
    </View>
  );
}

function ChipRow({ children, radio = true }: { children: ReactNode; radio?: boolean }) {
  return (
    <View
      accessibilityRole={radio ? 'radiogroup' : undefined}
      className="flex-row flex-wrap gap-1.5"
    >
      {children}
    </View>
  );
}

function CountryField({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (c: string) => void;
}) {
  const [query, setQuery] = useState('');
  const results = query.trim() ? searchCountries(query).slice(0, MAX_COUNTRY_RESULTS) : [];
  return (
    <Field label="Country" caption="Used for food data and seasons.">
      <Text testID="profile-country">{countryName(value) ?? 'Not set'}</Text>
      <Input
        accessibilityLabel="Search countries"
        placeholder="Search to change"
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
      />
      {results.map((c) => (
        <Pressable
          key={c.code}
          accessibilityRole="button"
          accessibilityLabel={c.name}
          onPress={() => {
            onChange(c.code);
            setQuery('');
          }}
          className="min-h-[44px] flex-row items-center justify-between rounded-input px-3 active:bg-surface-2"
        >
          <Text>{c.name}</Text>
          <Text variant="caption" muted>
            {c.code}
          </Text>
        </Pressable>
      ))}
      {query.trim() && results.length === 0 ? (
        <Text variant="caption" muted>
          No matches.
        </Text>
      ) : null}
    </Field>
  );
}

function ProfileGoalsEditor({ profile }: { profile: Profile }) {
  const update = useUpdateProfile();
  const saved = profileGoalsForm(profile);
  const [form, setForm] = useState<ProfileGoalsForm>(saved);
  const [done, setDone] = useState(false);
  const set = (patch: Partial<ProfileGoalsForm>) => {
    setDone(false);
    setForm((f) => ({ ...f, ...patch }));
  };
  const check = profileGoalsPatch(form, new Date().getFullYear());
  const errors = check.ok ? {} : check.errors;
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);

  const toggleDiet = (id: ProfileGoalsForm['dietFlags'][number]) =>
    set({
      dietFlags: form.dietFlags.includes(id)
        ? form.dietFlags.filter((f) => f !== id)
        : [...form.dietFlags, id],
    });

  return (
    <Card className="gap-4" testID="profile-goals-card">
      <View className="gap-0.5">
        <Text variant="heading">Profile & goals</Text>
        <Text variant="caption" muted>
          Used to estimate your calorie and protein targets and your training plan.
        </Text>
      </View>

      <Field label="Sex" caption="Optional. Only used to estimate calorie targets.">
        <ChipRow>
          {SEX_OPTIONS.map((o) => (
            <Chip
              key={o.label}
              testID={`sex-${o.id ?? 'none'}`}
              label={o.label}
              selected={form.sex === o.id}
              onPress={() => set({ sex: o.id })}
            />
          ))}
        </ChipRow>
      </Field>

      <Input
        label="Birth year"
        value={form.birthYear}
        onChangeText={(t) => set({ birthYear: t })}
        keyboardType="number-pad"
        maxLength={4}
        error={errors.birthYear}
      />
      <Input
        label="Height (cm)"
        value={form.heightCm}
        onChangeText={(t) => set({ heightCm: t })}
        keyboardType="decimal-pad"
        error={errors.heightCm}
      />
      <Input
        label="Weight (kg)"
        value={form.weightKg}
        onChangeText={(t) => set({ weightKg: t })}
        keyboardType="decimal-pad"
        error={errors.weightKg}
      />

      <Field label="Goal">
        <ChipRow>
          {GOALS.map((g) => (
            <Chip
              key={g.id}
              label={g.label}
              selected={form.goal === g.id}
              onPress={() => set({ goal: g.id })}
            />
          ))}
        </ChipRow>
      </Field>

      <Field label="Activity level">
        <ChipRow>
          {ACTIVITY_LEVELS.map((a) => (
            <Chip
              key={a.id}
              label={a.label}
              selected={form.activityLevel === a.id}
              onPress={() => set({ activityLevel: a.id })}
            />
          ))}
        </ChipRow>
      </Field>

      <Field label="Diet">
        <ChipRow radio={false}>
          <Chip
            label="None"
            selected={form.dietFlags.length === 0}
            onPress={() => set({ dietFlags: [] })}
          />
          {DIET_FLAGS.map((f) => (
            <Chip
              key={f.id}
              label={f.label}
              selected={form.dietFlags.includes(f.id)}
              onPress={() => toggleDiet(f.id)}
            />
          ))}
        </ChipRow>
      </Field>

      <CountryField value={form.country} onChange={(country) => set({ country })} />

      <Field label="Training days per week">
        <ChipRow>
          {TRAINING_DAYS.map((d) => (
            <Chip
              key={d}
              label={String(d)}
              accessibilityLabel={`${d} days a week`}
              selected={form.trainingDays === d}
              onPress={() => set({ trainingDays: d })}
            />
          ))}
        </ChipRow>
      </Field>

      <Button
        testID="profile-goals-save"
        label="Save"
        disabled={!dirty || !check.ok}
        loading={update.isPending}
        onPress={() => {
          if (!check.ok) return;
          // Targets, the day context and the training plan all derive from the profile query,
          // which useUpdateProfile refreshes.
          update.mutate(check.patch, { onSuccess: () => setDone(true) });
        }}
      />
      {update.error ? (
        <Text variant="caption" colorClassName="text-danger" accessibilityLiveRegion="polite">
          {update.error.message}
        </Text>
      ) : done && !dirty ? (
        <Text variant="caption" colorClassName="text-success" accessibilityLiveRegion="polite">
          Saved
        </Text>
      ) : null}
    </Card>
  );
}

/** Settings → Profile & goals: the body metrics and preferences behind nutrition targets. */
export function ProfileGoalsCard() {
  const { data: profile } = useProfile();
  if (!profile) return null;
  return <ProfileGoalsEditor key={profile.id} profile={profile} />;
}
