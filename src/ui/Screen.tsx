import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

export interface ScreenProps {
  children: ReactNode;
  /** Wrap content in a ScrollView. Default false. */
  scroll?: boolean;
  /** Safe-area edges to pad. Defaults to left/right (headers and the tab bar handle top/bottom). */
  edges?: Edge[];
  className?: string;
}

export function Screen({
  children,
  scroll = false,
  edges = ['left', 'right'],
  className,
}: ScreenProps) {
  return (
    <SafeAreaView edges={edges} className="flex-1 bg-bg">
      {scroll ? (
        <ScrollView
          className="flex-1"
          contentContainerClassName={`px-4 py-4 gap-3 ${className ?? ''}`}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View className={`flex-1 px-4 py-4 gap-3 ${className ?? ''}`}>{children}</View>
      )}
    </SafeAreaView>
  );
}
