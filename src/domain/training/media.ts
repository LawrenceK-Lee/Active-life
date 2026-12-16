// Which pictures an exercise shows: 3D illustrations when it has them, else the dataset photos.
// Pure: no React, no IO.

export interface ExerciseMediaSource {
  imageStart: string | null;
  imageEnd: string | null;
  illustrationStart: string | null;
  illustrationEnd: string | null;
  illustrationCredit: string | null;
}

export interface ExerciseFrame {
  label: 'Start' | 'End' | 'Movement';
  /** Storage path in the exercise-images bucket, or null for a placeholder. */
  path: string | null;
}

export interface ExerciseMedia {
  kind: '3d' | 'photo';
  frames: ExerciseFrame[];
  credit: string | null;
}

export function exerciseMedia(e: ExerciseMediaSource): ExerciseMedia {
  if (e.illustrationStart) {
    return {
      kind: '3d',
      frames: e.illustrationEnd
        ? [
            { label: 'Start', path: e.illustrationStart },
            { label: 'End', path: e.illustrationEnd },
          ]
        : [{ label: 'Movement', path: e.illustrationStart }],
      credit: e.illustrationCredit,
    };
  }
  return {
    kind: 'photo',
    frames: [
      { label: 'Start', path: e.imageStart },
      { label: 'End', path: e.imageEnd },
    ],
    credit: null,
  };
}

/** List thumbnail: the 3D start frame when there is one. */
export function thumbnailPath(e: Pick<ExerciseMediaSource, 'imageStart' | 'illustrationStart'>) {
  return e.illustrationStart ?? e.imageStart;
}
