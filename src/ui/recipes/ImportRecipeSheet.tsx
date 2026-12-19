import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import {
  useImportRecipe,
  type RecipeImportInput,
  type RecipeImportResult,
} from '@/data/recipeImport';
import { canReadPhotoText } from '@/data/recipePhoto';

import { Button } from '../Button';
import { Input } from '../Input';
import { Text } from '../Text';
import { Sheet } from '../train/Sheet';

export interface ImportRecipeSheetProps {
  visible: boolean;
  country: string | null | undefined;
  onImported: (result: RecipeImportResult) => void;
  onClose: () => void;
}

const PICKER_OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  // Full quality: small print reads better, and the photo never leaves the phone.
  quality: 1,
};

/** Import a recipe from a web link or a photo (camera or library). Fills the editor; saves nothing. */
function ImportRecipeForm({ country, onImported, onClose }: ImportRecipeSheetProps) {
  const [url, setUrl] = useState('');
  const [pickError, setPickError] = useState<string | null>(null);
  const run = useImportRecipe(country);
  const photos = canReadPhotoText();

  const start = (input: RecipeImportInput) => {
    setPickError(null);
    run.mutate(input, { onSuccess: onImported });
  };

  const fromPhoto = async (camera: boolean) => {
    setPickError(null);
    try {
      if (camera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          setPickError('Allow camera access in your phone’s settings to photograph a recipe.');
          return;
        }
      }
      const result = camera
        ? await ImagePicker.launchCameraAsync(PICKER_OPTIONS)
        : await ImagePicker.launchImageLibraryAsync(PICKER_OPTIONS);
      const asset = result.canceled ? null : result.assets[0];
      if (!asset) return;
      start({ kind: 'photo', uri: asset.uri });
    } catch (e) {
      setPickError(e instanceof Error ? e.message : 'Couldn’t open the photo.');
    }
  };

  const busy = run.isPending;
  const error = pickError ?? (run.isError ? run.error.message : null);

  return (
    <Sheet visible title="Import a recipe" onClose={busy ? () => {} : onClose}>
      <Text variant="caption" muted>
        {photos
          ? 'Paste a link to a recipe page, or photograph a cookbook page or recipe card (the text is read on your phone). '
          : Platform.OS === 'web'
            ? 'Paste a link to a recipe page (importing from a photo needs the phone app). '
            : 'Paste a link to a recipe page. '}
        Ingredients are matched to foods so the macros can be worked out when the recipe doesn’t
        list them.
      </Text>
      <Input
        label="Recipe link"
        value={url}
        onChangeText={setUrl}
        placeholder="https://…"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        inputMode="url"
        editable={!busy}
        onSubmitEditing={() => url.trim() && start({ kind: 'url', url: url.trim() })}
      />
      <Button
        label="Import link"
        onPress={() => start({ kind: 'url', url: url.trim() })}
        disabled={busy || url.trim() === ''}
        loading={busy && run.variables?.kind === 'url'}
      />
      {photos ? (
        <View className="flex-row gap-2">
          <Button
            label="Take photo"
            variant="ghost"
            className="flex-1"
            disabled={busy}
            loading={busy && run.variables?.kind === 'photo'}
            onPress={() => void fromPhoto(true)}
          />
          <Button
            label="Choose photo"
            variant="ghost"
            className="flex-1"
            disabled={busy}
            onPress={() => void fromPhoto(false)}
          />
        </View>
      ) : null}
      {busy ? (
        <Text variant="caption" muted accessibilityLiveRegion="polite">
          Reading the recipe and matching ingredients…
        </Text>
      ) : null}
      {error ? (
        <Text variant="caption" colorClassName="text-danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </Sheet>
  );
}

/** Mounts the form only while open, so every opening starts fresh. */
export function ImportRecipeSheet(props: ImportRecipeSheetProps) {
  return props.visible ? <ImportRecipeForm {...props} /> : null;
}
