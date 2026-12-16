import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '../Text';

export interface SheetProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}

/** Bottom sheet on a dimmed backdrop; tapping the backdrop closes it. */
export function Sheet({ visible, title, onClose, children, footer }: SheetProps) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end">
        <Pressable
          className="absolute inset-0 bg-text/40"
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
        />
        <SafeAreaView
          edges={['bottom']}
          className="max-h-[85%] rounded-t-card border border-border bg-surface"
          accessibilityViewIsModal
        >
          <View className="flex-row items-center justify-between px-4 pt-3">
            <Text variant="heading">{title}</Text>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close"
              className="min-h-[44px] min-w-[44px] items-center justify-center"
            >
              <Text variant="heading" muted>
                ✕
              </Text>
            </Pressable>
          </View>
          <ScrollView
            contentContainerClassName="gap-4 px-4 pb-4"
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
          {footer ? <View className="gap-2 border-t border-border px-4 py-3">{footer}</View> : null}
        </SafeAreaView>
      </View>
    </Modal>
  );
}
