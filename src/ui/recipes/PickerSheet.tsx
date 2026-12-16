import { Modal, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '../Text';

export interface PickerOption<V extends string> {
  value: V;
  label: string;
  hint?: string;
}

export interface PickerSheetProps<V extends string> {
  visible: boolean;
  title: string;
  options: readonly PickerOption<V>[];
  value: V;
  onSelect: (value: V) => void;
  onClose: () => void;
}

/** Bottom sheet with a single-choice list; picking an option closes it. */
export function PickerSheet<V extends string>({
  visible,
  title,
  options,
  value,
  onSelect,
  onClose,
}: PickerSheetProps<V>) {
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
          className="max-h-[70%] rounded-t-card border border-border bg-surface"
          accessibilityViewIsModal
        >
          <Text variant="heading" className="px-4 pb-2 pt-4">
            {title}
          </Text>
          <ScrollView contentContainerClassName="pb-3">
            {options.map((o) => {
              const selected = o.value === value;
              return (
                <Pressable
                  key={o.value}
                  accessibilityRole="radio"
                  accessibilityLabel={o.hint ? `${o.label}, ${o.hint}` : o.label}
                  accessibilityState={{ selected }}
                  onPress={() => {
                    onSelect(o.value);
                    onClose();
                  }}
                  className={`min-h-[48px] flex-row items-center justify-between px-4 active:opacity-80 ${selected ? 'bg-surface-2' : ''}`}
                >
                  <Text className={selected ? 'font-semibold' : ''}>{o.label}</Text>
                  {o.hint ? (
                    <Text variant="caption" muted>
                      {o.hint}
                    </Text>
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}
