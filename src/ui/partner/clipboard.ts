import { Platform } from 'react-native';

// expo-clipboard isn't installed: web uses the async Clipboard API; native shows selectable text.

/** True when copyText can work here. */
export function canCopy(): boolean {
  return (
    Platform.OS === 'web' && typeof navigator !== 'undefined' && !!navigator.clipboard?.writeText
  );
}

/** Copies text; resolves false when the clipboard isn't available or refuses. */
export async function copyText(text: string): Promise<boolean> {
  if (!canCopy()) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
