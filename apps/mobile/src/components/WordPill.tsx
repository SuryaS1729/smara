import React from "react";
import { Pressable, Text, type ViewStyle } from "react-native";
import { PILL_SHADOW, useSmaraTheme } from "../theme";

export function WordPill({
  label,
  onPress,
  muted = false,
  highlighted = false,
  style,
}: {
  label: string;
  onPress?: () => void;
  muted?: boolean;
  highlighted?: boolean;
  style?: ViewStyle;
}) {
  const theme = useSmaraTheme();

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={label}
      style={({ pressed }) => [
        {
          backgroundColor: highlighted ? theme.warningSoft : theme.surface,
          borderRadius: 10,
          paddingHorizontal: 15,
          paddingVertical: 9,
          borderWidth: 1,
          borderColor: highlighted ? "rgba(166, 106, 21, 0.22)" : "rgba(0, 0, 0, 0.035)",
          opacity: pressed ? 0.78 : 1,
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
        PILL_SHADOW,
        style,
      ]}
    >
      <Text
        numberOfLines={1}
        style={{
          fontFamily: theme.sansMedium,
          fontSize: 12.5,
          letterSpacing: -0.1,
          color: muted ? theme.textSubtle : theme.text,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
