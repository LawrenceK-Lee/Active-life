import { Button } from '../Button';
import { Card } from '../Card';
import { Text } from '../Text';

export interface CycleOffNoticeProps {
  onTurnOn: () => void;
  loading?: boolean;
  error?: string;
}

/** Shown if the Cycle route is reached while cycle tracking is off. */
export function CycleOffNotice({ onTurnOn, loading, error }: CycleOffNoticeProps) {
  return (
    <Card className="gap-2">
      <Text variant="heading">Cycle tracking is off</Text>
      <Text variant="caption" muted>
        Turn it on to see your phase, predictions and calendar. Anything you logged before is kept.
      </Text>
      <Button label="Turn on cycle tracking" onPress={onTurnOn} loading={loading} />
      {error ? (
        <Text variant="caption" colorClassName="text-danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </Card>
  );
}
