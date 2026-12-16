import { ActivityIndicator } from 'react-native';

import { usePartner } from '@/data';
import { useTheme } from '@/theme';
import { Card, Screen, Text } from '@/ui';
import { LinkedView } from '@/ui/partner/LinkedView';
import { NotLinkedView } from '@/ui/partner/NotLinkedView';

/** Settings → Partner (docs/SPEC.md §9.5): link, share flags, unlink. */
export default function PartnerScreen() {
  const { colors } = useTheme();
  const partner = usePartner();

  let body;
  if (partner.isPending) {
    body = <ActivityIndicator color={colors.primary} className="py-8" />;
  } else if (partner.isError) {
    body = (
      <Card>
        <Text variant="caption" colorClassName="text-danger">
          Couldn&apos;t load your partner. {partner.error.message}
        </Text>
      </Card>
    );
  } else if (partner.data) {
    body = <LinkedView partner={partner.data} />;
  } else {
    body = <NotLinkedView />;
  }

  return <Screen scroll>{body}</Screen>;
}
