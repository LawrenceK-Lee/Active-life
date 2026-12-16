// Local "rest is over" notifications. Best effort: every failure is swallowed, and web is a no-op.
import { Platform } from 'react-native';

type NotificationsModule = typeof import('expo-notifications');

let mod: NotificationsModule | null | undefined;
let handlerSet = false;

function notifications(): NotificationsModule | null {
  if (Platform.OS === 'web') return null;
  if (mod !== undefined) return mod;
  try {
    // Loaded lazily so a missing native module (or Expo Go limits) can never crash a screen.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = require('expo-notifications') as NotificationsModule;
  } catch {
    mod = null;
  }
  return mod;
}

function ensureHandler(n: NotificationsModule) {
  if (handlerSet) return;
  handlerSet = true;
  n.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/** Asks for notification permission once. Resolves false on web, denial or any error. */
export async function ensureNotificationPermission(): Promise<boolean> {
  const n = notifications();
  if (!n) return false;
  try {
    ensureHandler(n);
    const current = await n.getPermissionsAsync();
    if (current.granted) return true;
    if (!current.canAskAgain) return false;
    const asked = await n.requestPermissionsAsync();
    return asked.granted;
  } catch {
    return false;
  }
}

/** Schedules the rest-end notification at `endsAt` (epoch ms). Resolves to its id, or null. */
export async function scheduleRestEnd(
  endsAt: number,
  exerciseName?: string,
): Promise<string | null> {
  const n = notifications();
  if (!n || endsAt <= Date.now()) return null;
  try {
    ensureHandler(n);
    return await n.scheduleNotificationAsync({
      content: {
        title: 'Rest is over',
        body: exerciseName ? `Next set: ${exerciseName}` : 'Time for your next set.',
      },
      trigger: { type: n.SchedulableTriggerInputTypes.DATE, date: endsAt },
    });
  } catch {
    return null;
  }
}

export async function cancelRestEnd(id: string | null | undefined): Promise<void> {
  const n = notifications();
  if (!n || !id) return;
  try {
    await n.cancelScheduledNotificationAsync(id);
  } catch {
    // Already fired or gone.
  }
}
