import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ThemeProvider } from '@/theme';
import { LogSheet, type LogEntry } from '@/ui/cycle/LogSheet';

// The first render in a cold, parallel Jest run can be slow.
jest.setTimeout(20000);

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

async function renderSheet(props: Partial<React.ComponentProps<typeof LogSheet>> = {}) {
  const onSave = jest.fn<void, [LogEntry]>();
  const onDelete = jest.fn();
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <LogSheet
          visible
          date="2026-12-14"
          today="2026-12-16"
          onSave={onSave}
          onDelete={onDelete}
          onClose={jest.fn()}
          {...props}
        />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
  return { onSave, onDelete };
}

const selected = (label: string) =>
  screen.getByRole('button', { name: label }).props.accessibilityState?.selected;

describe('LogSheet', () => {
  it('pre-fills from the existing row and saves the edited payload', async () => {
    const { onSave } = await renderSheet({
      existing: {
        date: '2026-12-14',
        flow: 'medium',
        symptoms: ['cramps', 'bloating'],
        moods: ['tired'],
        notes: 'Long day',
      },
    });
    expect(selected('Medium')).toBe(true);
    expect(selected('Cramps')).toBe(true);
    expect(selected('Bloating')).toBe(true);
    expect(selected('Tired')).toBe(true);
    expect(selected('Headache')).toBe(false);
    expect(screen.getByDisplayValue('Long day')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Delete entry' })).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Heavy' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Cramps' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Back pain' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Anxious' }));
    await fireEvent.changeText(screen.getByLabelText('Notes'), '  Rest day  ');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    expect(onSave).toHaveBeenCalledWith({
      date: '2026-12-14',
      flow: 'heavy',
      symptoms: ['bloating', 'back_pain'],
      moods: ['tired', 'anxious'],
      notes: 'Rest day',
    });
  });

  it('starts empty for a new date, has no Delete, and saves null notes', async () => {
    const { onSave } = await renderSheet();
    expect(selected('None')).toBe(true);
    expect(screen.queryByRole('button', { name: 'Delete entry' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Spotting' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledWith({
      date: '2026-12-14',
      flow: 'spotting',
      symptoms: [],
      moods: [],
      notes: null,
    });
  });

  it('calls onDelete for an existing entry', async () => {
    const { onDelete } = await renderSheet({
      existing: { date: '2026-12-14', flow: 'light', symptoms: [], moods: [], notes: null },
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Delete entry' }));
    expect(onDelete).toHaveBeenCalled();
  });
});
