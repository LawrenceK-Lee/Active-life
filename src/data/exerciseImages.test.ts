import { exerciseImageUrl } from './exerciseImages';

describe('exerciseImageUrl', () => {
  const original = process.env.EXPO_PUBLIC_SUPABASE_URL;
  afterEach(() => {
    process.env.EXPO_PUBLIC_SUPABASE_URL = original;
  });

  it('builds the public storage URL', () => {
    process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://abc.supabase.co/';
    expect(exerciseImageUrl('3_4_sit-up/0.jpg')).toBe(
      'https://abc.supabase.co/storage/v1/object/public/exercise-images/3_4_sit-up/0.jpg',
    );
  });
});
