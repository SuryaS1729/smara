import React from "react";
import { Pressable, Text, type ViewStyle } from "react-native";
import { PILL_SHADOW, useSmaraTheme } from "../theme";

export type WordPillTone = "default" | "fading" | "mastered" | "suggestion";

export function WordPill({
  label,
  onPress,
  muted = false,
  tone,
  style,
}: {
  label: string;
  onPress?: () => void;
  muted?: boolean;
  highlighted?: boolean;
  tone?: WordPillTone;
  style?: ViewStyle;
}) {
  const theme = useSmaraTheme();
  const isSuggestion = tone === "suggestion" || muted;

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={label}
      style={({ pressed }) => [
        {
          backgroundColor: theme.surface,
          borderRadius: 10,
          paddingHorizontal: 15,
          paddingVertical: 9,
          borderWidth: 1,
          borderColor: "rgba(0, 0, 0, 0.035)",
          flexDirection: "row",
          alignItems: "center",
          opacity: pressed ? 0.78 : isSuggestion ? 0.85 : 1,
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
          color: isSuggestion ? theme.textSubtle : theme.text,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
