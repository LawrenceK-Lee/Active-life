import { Image, View } from 'react-native';

import { Text } from '../Text';

export interface RecipeImageProps {
  uri: string | null | undefined;
  title: string;
  /** Tailwind size/shape classes, e.g. "h-[180px] w-full" or "h-16 w-16 rounded-input". */
  className: string;
  /** Show the title's initial in the placeholder (large hero) or not (thumbnail). */
  showInitial?: boolean;
}

/** A recipe photo, or a themed placeholder when there is none. */
export function RecipeImage({ uri, title, className, showInitial = false }: RecipeImageProps) {
  if (uri) {
    return (
      <Image
        source={{ uri }}
        accessibilityLabel={`Photo of ${title}`}
        resizeMode="cover"
        className={`bg-surface-2 ${className}`}
      />
    );
  }
  return (
    <View
      accessible
      accessibilityLabel="No photo"
      className={`items-center justify-center bg-surface-2 ${className}`}
    >
      {showInitial ? (
        <Text variant="display" colorClassName="text-primary">
          {title.trim().charAt(0).toUpperCase() || '·'}
        </Text>
      ) : null}
    </View>
  );
}
