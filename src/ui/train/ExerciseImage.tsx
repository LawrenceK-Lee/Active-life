import { useState } from 'react';
import { Image, View, type ImageResizeMode } from 'react-native';

import { exerciseImageUrl } from '@/data/exerciseImages';

import { Text } from '../Text';

export interface ExerciseImageProps {
  /** Storage path (exercises.image_start / image_end), or null when the dataset has none. */
  path: string | null;
  /** Spoken description. */
  label: string;
  className?: string;
  resizeMode?: ImageResizeMode;
  /** Short text inside the placeholder (e.g. "No image"). */
  placeholderText?: string;
}

/** Exercise photo with a themed placeholder when it's missing or fails to load. */
export function ExerciseImage({
  path,
  label,
  className,
  resizeMode = 'cover',
  placeholderText,
}: ExerciseImageProps) {
  const [failed, setFailed] = useState(false);
  const bg = className?.includes('bg-') ? '' : 'bg-surface-2';
  if (!path || failed) {
    return (
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${label} (no image)`}
        className={`items-center justify-center overflow-hidden ${bg} ${className ?? ''}`}
      >
        {placeholderText ? (
          <Text variant="caption" muted>
            {placeholderText}
          </Text>
        ) : null}
      </View>
    );
  }
  return (
    <View className={`overflow-hidden ${bg} ${className ?? ''}`}>
      <Image
        source={{ uri: exerciseImageUrl(path) }}
        accessibilityLabel={label}
        resizeMode={resizeMode}
        onError={() => setFailed(true)}
        style={{ width: '100%', height: '100%' }}
      />
    </View>
  );
}
