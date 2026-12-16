import { exerciseMedia, thumbnailPath } from './media';

const photos = {
  imageStart: 'squat/0.jpg',
  imageEnd: 'squat/1.jpg',
  illustrationStart: null,
  illustrationEnd: null,
  illustrationCredit: null,
};

describe('exerciseMedia', () => {
  it('uses the photos when there is no 3D illustration', () => {
    expect(exerciseMedia(photos)).toEqual({
      kind: 'photo',
      frames: [
        { label: 'Start', path: 'squat/0.jpg' },
        { label: 'End', path: 'squat/1.jpg' },
      ],
      credit: null,
    });
    expect(thumbnailPath(photos)).toBe('squat/0.jpg');
  });

  it('prefers 3D start/end frames, with the credit', () => {
    const m = exerciseMedia({
      ...photos,
      illustrationStart: '3d/squat-start.webp',
      illustrationEnd: '3d/squat-end.webp',
      illustrationCredit: '3D © Studio',
    });
    expect(m.kind).toBe('3d');
    expect(m.frames.map((f) => f.path)).toEqual(['3d/squat-start.webp', '3d/squat-end.webp']);
    expect(m.credit).toBe('3D © Studio');
  });

  it('shows a single 3D loop as one Movement frame', () => {
    const e = { ...photos, illustrationStart: '3d/squat.gif' };
    expect(exerciseMedia(e).frames).toEqual([{ label: 'Movement', path: '3d/squat.gif' }]);
    expect(thumbnailPath(e)).toBe('3d/squat.gif');
  });
});
