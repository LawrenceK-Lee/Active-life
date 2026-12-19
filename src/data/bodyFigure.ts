// Which body figure the muscle heat map draws for the signed-in user.
import { bodyFigureFor, type BodyFigure } from '@/domain/training';

import { useCycleEnabled } from './cycle';
import { useProfile } from './profile';

export function useBodyFigure(): BodyFigure {
  const { data: profile } = useProfile();
  const cycleOn = useCycleEnabled();
  const sex = profile?.sex === 'female' || profile?.sex === 'male' ? profile.sex : null;
  return bodyFigureFor(sex, cycleOn);
}
