import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { aiLookupsEnabled, useMealLookup } from '@/data/mealLookup';
import { useProfile } from '@/data/profile';
import type { Nutrients, Slot } from '@/domain/nutrition';
import type { MealCandidate } from '@/domain/nutrition/importTypes';

import { Button } from '../Button';
import { Input } from '../Input';
import { Text } from '../Text';
import { Sheet } from '../train/Sheet';
import { SLOT_LABEL } from './format';

type FieldKey = 'kcal' | 'protein_g' | 'carbs_g' | 'fat_g' | 'iron_mg';

const FIELDS: readonly { key: FieldKey; label: string }[] = [
  { key: 'kcal', label: 'kcal' },
  { key: 'protein_g', label: 'Protein g' },
  { key: 'carbs_g', label: 'Carbs g' },
  { key: 'fat_g', label: 'Fat g' },
  { key: 'iron_mg', label: 'Iron mg' },
];

const EMPTY: Record<FieldKey, string> = {
  kcal: '',
  protein_g: '',
  carbs_g: '',
  fat_g: '',
  iron_mg: '',
};

export interface CustomEntrySheetProps {
  visible: boolean;
  slot: Slot;
  saving?: boolean;
  onSave: (label: string, nutrients: Partial<Nutrients> | null) => void;
  onClose: () => void;
}

/** Parses the optional numbers; returns an error message for an invalid one. */
export function parseCustomNutrients(values: Record<FieldKey, string>): {
  nutrients: Partial<Nutrients> | null;
  error?: string;
} {
  const out: Partial<Nutrients> = {};
  for (const { key, label } of FIELDS) {
    const text = values[key].trim().replace(',', '.');
    if (text === '') continue;
    const n = Number(text);
    if (!Number.isFinite(n) || n < 0)
      return { nutrients: null, error: `${label}: enter a number.` };
    out[key] = n;
  }
  return { nutrients: Object.keys(out).length > 0 ? out : null };
}

function numText(n: number | undefined): string {
  return n === undefined ? '' : String(Math.round(n * 10) / 10);
}

/** Field values for a picked lookup result (one serving). */
export function valuesFromCandidate(c: MealCandidate): Record<FieldKey, string> {
  return {
    kcal: numText(c.nutrition.kcal === undefined ? undefined : Math.round(c.nutrition.kcal)),
    protein_g: numText(c.nutrition.protein_g),
    carbs_g: numText(c.nutrition.carbs_g),
    fat_g: numText(c.nutrition.fat_g),
    iron_mg: numText(c.nutrition.iron_mg),
  };
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** "Published · usda" style line under a lookup result. */
export function candidateSourceText(c: MealCandidate): string {
  if (c.basis === 'estimate') return 'Estimate for a typical serving';
  if (c.sourceUrl) return `From ${hostOf(c.sourceUrl)}`;
  return c.provider === 'off' ? 'From Open Food Facts' : 'From USDA FoodData Central';
}

function CandidateRow({
  candidate,
  selected,
  onPress,
}: {
  candidate: MealCandidate;
  selected: boolean;
  onPress: () => void;
}) {
  const n = candidate.nutrition;
  const macros = [
    n.kcal !== undefined ? `${Math.round(n.kcal)} kcal` : null,
    n.protein_g !== undefined ? `P ${Math.round(n.protein_g)} g` : null,
    n.carbs_g !== undefined ? `C ${Math.round(n.carbs_g)} g` : null,
    n.fat_g !== undefined ? `F ${Math.round(n.fat_g)} g` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const title = candidate.brand ? `${candidate.name} · ${candidate.brand}` : candidate.name;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, selected }}
      accessibilityLabel={`${title}, ${candidate.serving}, ${macros}`}
      onPress={onPress}
      className={`gap-0.5 rounded-card border p-3 active:opacity-80 ${selected ? 'border-primary bg-surface-2' : 'border-border'}`}
    >
      <Text className="font-semibold">{title}</Text>
      <Text variant="caption" muted>
        {candidate.serving}
      </Text>
      <Text variant="caption">{macros}</Text>
      <Text variant="caption" muted>
        {candidateSourceText(candidate)}
      </Text>
    </Pressable>
  );
}

/** Label plus optional kcal / protein / carbs / fat / iron, with an online lookup for eaten-out meals. */
function CustomEntryForm({ visible, slot, saving, onSave, onClose }: CustomEntrySheetProps) {
  const [label, setLabel] = useState('');
  const [values, setValues] = useState(EMPTY);
  const [error, setError] = useState<string | undefined>();
  const { data: profile } = useProfile();
  const lookup = useMealLookup(profile?.country);
  const [candidates, setCandidates] = useState<MealCandidate[] | null>(null);
  const [searchedWeb, setSearchedWeb] = useState(false);
  const [webError, setWebError] = useState<string | undefined>();
  const [picked, setPicked] = useState<number | null>(null);
  const webSearch = aiLookupsEnabled();

  const runLookup = (web: boolean) => {
    const query = label.trim();
    if (query.length < 2) {
      setError('Type what you had first, e.g. "chicken burrito".');
      return;
    }
    setError(undefined);
    setPicked(null);
    lookup.mutate(
      { query, web },
      {
        onSuccess: (r) => {
          setSearchedWeb(r.searchedWeb);
          setWebError(r.webError);
          // Nothing in the food databases: search the web straight away.
          if (!web && webSearch && r.candidates.length === 0) {
            runLookup(true);
            return;
          }
          setCandidates(r.candidates);
        },
      },
    );
  };

  const pick = (i: number) => {
    if (!candidates?.[i]) return;
    setPicked(i);
    setValues(valuesFromCandidate(candidates[i]));
  };

  const save = () => {
    if (label.trim() === '') {
      setError('Give it a name, e.g. "Toast and eggs".');
      return;
    }
    const parsed = parseCustomNutrients(values);
    if (parsed.error) {
      setError(parsed.error);
      return;
    }
    onSave(label.trim(), parsed.nutrients);
  };

  return (
    <Sheet
      visible={visible}
      title={`Custom ${SLOT_LABEL[slot].toLowerCase()}`}
      onClose={onClose}
      footer={<Button label="Save" onPress={save} loading={saving} />}
    >
      <Input
        label="What did you have?"
        value={label}
        onChangeText={setLabel}
        placeholder="e.g. Chicken burrito from Guzman"
      />
      <View className="flex-row gap-2">
        <Button
          label="Look up nutrition"
          variant="ghost"
          className="flex-1"
          testID="meal-lookup"
          loading={lookup.isPending && !lookup.variables?.web}
          disabled={lookup.isPending}
          onPress={() => runLookup(false)}
        />
        {webSearch && candidates !== null && !searchedWeb ? (
          <Button
            label="Search the web"
            variant="ghost"
            className="flex-1"
            disabled={lookup.isPending}
            onPress={() => runLookup(true)}
          />
        ) : null}
      </View>
      {lookup.isPending && lookup.variables?.web ? (
        <Text variant="caption" muted accessibilityLiveRegion="polite">
          Searching restaurant menus and nutrition sites…
        </Text>
      ) : null}
      {lookup.isError ? (
        <Text variant="caption" colorClassName="text-danger">
          {lookup.error.message}
        </Text>
      ) : null}
      {candidates && candidates.length > 0 ? (
        <View accessibilityRole="radiogroup" className="gap-2">
          {candidates.map((c, i) => (
            <CandidateRow
              key={`${c.name}-${i}`}
              candidate={c}
              selected={picked === i}
              onPress={() => pick(i)}
            />
          ))}
        </View>
      ) : null}
      {candidates && candidates.length === 0 && !lookup.isPending ? (
        <Text variant="caption" muted accessibilityLiveRegion="polite">
          {webError ?? (webSearch ? 'Couldn’t find that one.' : 'Not in the food databases.')} Type
          the calories below, that’s enough.
        </Text>
      ) : null}
      <Text variant="caption" muted>
        {picked !== null
          ? 'Filled in for one serving. Adjust if you had more or less.'
          : 'Optional: add what you know, it keeps the rest of your day on target.'}
      </Text>
      <View className="flex-row flex-wrap gap-2">
        {FIELDS.map(({ key, label: l }) => (
          <View key={key} className="min-w-[96px] flex-1">
            <Input
              label={l}
              value={values[key]}
              onChangeText={(t) => setValues((v) => ({ ...v, [key]: t }))}
              keyboardType="decimal-pad"
              placeholder="–"
            />
          </View>
        ))}
      </View>
      {error ? (
        <Text variant="caption" colorClassName="text-danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </Sheet>
  );
}

/** Mounts the form only while open, so every opening starts fresh. */
export function CustomEntrySheet(props: CustomEntrySheetProps) {
  return props.visible ? <CustomEntryForm {...props} /> : null;
}
