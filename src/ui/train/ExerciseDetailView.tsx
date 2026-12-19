import { useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { ExerciseDetail } from '@/data';
import { MUSCLE_LABELS, isDatasetMuscle, muscleLoad } from '@/domain/training';

import { Card } from '../Card';
import { Text } from '../Text';
import { BodyHeatMap } from './BodyHeatMap';
import { ExerciseImage } from './ExerciseImage';
import { capitalize, equipmentChipLabel } from './labels';

export const SAFETY_NOTE = 'Use a weight you can control; stop if you feel pain.';

function muscleLabel(name: string): string {
  return isDatasetMuscle(name) ? MUSCLE_LABELS[name] : capitalize(name);
}

function Tag({ label, accent }: { label: string; accent?: boolean }) {
  return (
    <View className={`rounded-pill px-3 py-1.5 ${accent ? 'bg-accent' : 'bg-surface-2'}`}>
      <Text variant="caption" colorClassName={accent ? 'text-accent-contrast' : 'text-text'}>
        {label}
      </Text>
    </View>
  );
}

function Bullets({ items }: { items: string[] }) {
  return (
    <View className="gap-1">
      {items.map((item, i) => (
        <View key={i} className="flex-row gap-2">
          <Text muted>•</Text>
          <Text className="flex-1">{item}</Text>
        </View>
      ))}
    </View>
  );
}

/**
 * Exercise detail in SPEC §10 order: images → chips → steps → cues → mistakes → safety → heat map.
 * Exercises without pictures skip the image row.
 */
export function ExerciseDetailView({ exercise }: { exercise: ExerciseDetail }) {
  const [enlarged, setEnlarged] = useState<{ path: string | null; label: string } | null>(null);
  const load = muscleLoad([{ exercise, sets: 1 }]);
  const images = exercise.media.frames;
  const is3d = exercise.media.kind === '3d';
  // Our own exercises have no pictures: no empty Start/End boxes, just the chips.
  const hasImages = images.some((img) => img.path !== null);

  return (
    <>
      <ScrollView contentContainerClassName="gap-3 px-4 py-4" testID="exercise-detail">
        <Text variant="title">{exercise.name}</Text>
        {hasImages ? (
          <View className="flex-row gap-2" testID="exercise-images">
            {images.map((img) => (
              <Pressable
                key={img.label}
                className="flex-1 gap-1"
                onPress={() => setEnlarged(img)}
                disabled={!img.path}
                accessibilityRole="button"
                accessibilityLabel={`${img.label === 'Movement' ? 'Movement' : `${img.label} position`}. Tap to enlarge.`}
              >
                <ExerciseImage
                  path={img.path}
                  label={`${exercise.name}, ${is3d ? '3D illustration, ' : ''}${img.label.toLowerCase()}${img.label === 'Movement' ? '' : ' position'}`}
                  className="aspect-square w-full rounded-input"
                  placeholderText="No image"
                />
                <Text variant="caption" muted>
                  {img.label}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {exercise.media.credit ? (
          <Text variant="caption" muted>
            {exercise.media.credit}
          </Text>
        ) : null}
        <View className="flex-row flex-wrap gap-1.5" accessibilityLabel="Details">
          {exercise.primaryMuscles.map((m) => (
            <Tag key={`p-${m}`} label={muscleLabel(m)} accent />
          ))}
          {exercise.secondaryMuscles.map((m) => (
            <Tag key={`s-${m}`} label={muscleLabel(m)} />
          ))}
          {exercise.equipment || !hasImages ? (
            <Tag label={equipmentChipLabel(exercise.equipment, hasImages)} />
          ) : null}
          <Tag label={capitalize(exercise.level)} />
        </View>
        {exercise.instructions.length > 0 ? (
          <Card className="gap-2">
            <Text variant="heading">How to do it</Text>
            {exercise.instructions.map((step, i) => (
              <View key={i} className="flex-row gap-2">
                <Text muted className="w-5">
                  {i + 1}.
                </Text>
                <Text className="flex-1">{step}</Text>
              </View>
            ))}
          </Card>
        ) : null}
        {exercise.formCues.length > 0 ? (
          <Card className="gap-2" testID="form-cues">
            <Text variant="heading">Form cues</Text>
            <Bullets items={exercise.formCues} />
          </Card>
        ) : null}
        {exercise.commonMistakes.length > 0 ? (
          <Card className="gap-2" testID="common-mistakes">
            <Text variant="heading">Common mistakes</Text>
            <Bullets items={exercise.commonMistakes} />
          </Card>
        ) : null}
        <Text variant="caption" muted>
          {SAFETY_NOTE}
        </Text>
        <Card className="items-center gap-2">
          <Text variant="heading" className="self-start">
            Muscles worked
          </Text>
          <BodyHeatMap load={load} scale={0.55} />
        </Card>
      </ScrollView>
      <Modal
        visible={enlarged !== null}
        animationType="fade"
        onRequestClose={() => setEnlarged(null)}
      >
        <SafeAreaView className="flex-1 bg-bg">
          <View className="flex-row items-center justify-between px-4 py-2">
            <Text variant="heading">{enlarged?.label}</Text>
            <Pressable
              onPress={() => setEnlarged(null)}
              accessibilityRole="button"
              accessibilityLabel="Close image"
              className="min-h-[44px] min-w-[44px] items-center justify-center"
            >
              <Text variant="heading">✕</Text>
            </Pressable>
          </View>
          {enlarged ? (
            <ExerciseImage
              path={enlarged.path}
              label={`${exercise.name}, ${enlarged.label.toLowerCase()} position`}
              resizeMode="contain"
              className="flex-1 bg-bg"
              placeholderText="No image"
            />
          ) : null}
        </SafeAreaView>
      </Modal>
    </>
  );
}
