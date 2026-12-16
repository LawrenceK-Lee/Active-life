import { View, type ViewProps } from 'react-native';

export interface CardProps extends ViewProps {
  className?: string;
}

export function Card({ className, ...rest }: CardProps) {
  return (
    <View
      className={`rounded-card border border-border bg-surface p-[14px] ${className ?? ''}`}
      {...rest}
    />
  );
}
