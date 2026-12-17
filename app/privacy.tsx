import { View } from 'react-native';

import { PRIVACY_POLICY, PRIVACY_POLICY_EFFECTIVE } from '@/domain/privacyPolicy';
import { Card, Screen, Text } from '@/ui';

/** Settings → Privacy policy. Same text as docs/privacy-policy.md (src/domain/privacyPolicy.ts). */
export default function PrivacyScreen() {
  return (
    <Screen scroll>
      <Text variant="caption" muted>
        {PRIVACY_POLICY_EFFECTIVE}
      </Text>
      {PRIVACY_POLICY.map((section) => (
        <Card key={section.heading} className="gap-2">
          <Text variant="heading">{section.heading}</Text>
          {section.blocks.map((block, i) =>
            block.kind === 'p' ? (
              <Text key={i}>{block.text}</Text>
            ) : (
              <View key={i} className="gap-1">
                {block.items.map((item) => (
                  <View key={item} className="flex-row gap-2">
                    <Text>{'•'}</Text>
                    <Text className="flex-1">{item}</Text>
                  </View>
                ))}
              </View>
            ),
          )}
        </Card>
      ))}
    </Screen>
  );
}
