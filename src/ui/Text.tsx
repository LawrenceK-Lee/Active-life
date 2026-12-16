import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

export type TextVariant = 'display' | 'title' | 'heading' | 'body' | 'caption';

const VARIANT_CLASS: Record<TextVariant, string> = {
  display: 'text-display font-bold',
  title: 'text-title font-bold',
  heading: 'text-heading font-semibold',
  body: 'text-body',
  caption: 'text-caption',
};

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  muted?: boolean;
  /** Replaces the default colour class (`text-text` / `text-text-muted`), e.g. `text-primary`. */
  colorClassName?: string;
  className?: string;
}

export function Text({
  variant = 'body',
  muted = false,
  colorClassName,
  className,
  accessibilityRole,
  ...rest
}: TextProps) {
  const isHeading = variant === 'display' || variant === 'title' || variant === 'heading';
  return (
    <RNText
      accessibilityRole={accessibilityRole ?? (isHeading ? 'header' : undefined)}
      className={`${VARIANT_CLASS[variant]} ${colorClassName ?? (muted ? 'text-text-muted' : 'text-text')} ${className ?? ''}`}
      {...rest}
    />
  );
}
