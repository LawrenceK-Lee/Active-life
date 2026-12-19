import { render } from '@testing-library/react-native';

import { ThemeProvider } from '@/theme';
import { BodyHeatMap } from '@/ui/train/BodyHeatMap';

const mockGenders: string[] = [];
let mockFigure: 'female' | 'male' = 'male';

jest.mock('react-native-body-highlighter', () => ({
  __esModule: true,
  default: ({ gender }: { gender: string }) => {
    mockGenders.push(gender);
    return null;
  },
}));
jest.mock('@/data/bodyFigure', () => ({ useBodyFigure: () => mockFigure }));

beforeEach(() => {
  mockGenders.length = 0;
});

describe('BodyHeatMap figure', () => {
  it("draws the female figure for a female user's profile", async () => {
    mockFigure = 'female';
    await render(
      <ThemeProvider>
        <BodyHeatMap load={{ quadriceps: 1 }} />
      </ThemeProvider>,
    );
    expect(mockGenders).toEqual(['female', 'female']);
  });

  it('lets an explicit figure override the profile', async () => {
    mockFigure = 'female';
    await render(
      <ThemeProvider>
        <BodyHeatMap load={{ quadriceps: 1 }} figure="male" />
      </ThemeProvider>,
    );
    expect(mockGenders).toEqual(['male', 'male']);
  });
});
