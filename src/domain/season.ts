export type Hemisphere = 'north' | 'south';
export type Season = 'summer' | 'autumn' | 'winter' | 'spring';

const NORTH_BY_MONTH: readonly Season[] = [
  'winter', // Jan
  'winter', // Feb
  'spring', // Mar
  'spring', // Apr
  'spring', // May
  'summer', // Jun
  'summer', // Jul
  'summer', // Aug
  'autumn', // Sep
  'autumn', // Oct
  'autumn', // Nov
  'winter', // Dec
];

const OPPOSITE: Record<Season, Season> = {
  summer: 'winter',
  autumn: 'spring',
  winter: 'summer',
  spring: 'autumn',
};

/** Meteorological season (whole calendar months) for a date's local month. */
export function seasonFor(date: Date, hemisphere: Hemisphere): Season {
  const north = NORTH_BY_MONTH[date.getMonth()];
  return hemisphere === 'north' ? north : OPPOSITE[north];
}
