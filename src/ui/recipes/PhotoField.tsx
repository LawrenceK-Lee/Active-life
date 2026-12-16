import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { View } from 'react-native';

import { useUploadRecipeImage } from '@/data/recipes';

import { Button } from '../Button';
import { Text } from '../Text';
import { RecipeImage } from './RecipeImage';

export interface PhotoFieldProps {
  value: string | null;
  title: string;
  onChange: (url: string | null) => void;
}

/** Optional recipe photo: pick from the library (a file input on web), upload, keep the URL. */
export function PhotoField({ value, title, onChange }: PhotoFieldProps) {
  const upload = useUploadRecipeImage();
  const [error, setError] = useState<string | null>(null);

  const pick = async () => {
    setError(null);
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.8,
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    try {
      const url = await upload.mutateAsync({ uri: asset.uri, mimeType: asset.mimeType });
      onChange(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed.');
    }
  };

  return (
    <View className="gap-2">
      {value ? (
        <RecipeImage
          uri={value}
          title={title || 'recipe'}
          className="h-[160px] w-full rounded-card"
        />
      ) : null}
      <View className="flex-row gap-2">
        <Button
          label={value ? 'Change photo' : 'Add photo'}
          variant="ghost"
          className="flex-1"
          loading={upload.isPending}
          onPress={() => void pick()}
        />
        {value ? <Button label="Remove" variant="ghost" onPress={() => onChange(null)} /> : null}
      </View>
      {error ? (
        <Text variant="caption" colorClassName="text-danger">
          {error}
        </Text>
      ) : (
        <Text variant="caption" muted>
          Optional.
        </Text>
      )}
    </View>
  );
}
