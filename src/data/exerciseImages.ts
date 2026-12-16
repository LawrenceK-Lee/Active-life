export const EXERCISE_IMAGES_BUCKET = 'exercise-images';

/**
 * Public URL of an exercise image, from its storage object path
 * (exercises.image_start / image_end, e.g. "barbell_squat/0.jpg").
 */
export function exerciseImageUrl(path: string): string {
  const base = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').replace(/\/+$/, '');
  const objectPath = path.replace(/^\/+/, '');
  return `${base}/storage/v1/object/public/${EXERCISE_IMAGES_BUCKET}/${objectPath}`;
}
