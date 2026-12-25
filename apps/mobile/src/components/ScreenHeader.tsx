import { ArrowLeft } from "lucide-react-native";
import React, { type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { useSmaraTheme } from "../theme";

export function ScreenHeader({
  onBack,
  backLabel = "Back to home",
  right,
}: {
  onBack: () => void;
  backLabel?: string;
  right?: ReactNode;
}) {
  const theme = useSmaraTheme();

  return (
    <View
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        paddingHorizontal: 22,
        paddingTop: 10,
        paddingBottom: 6,
      }}
    >
      <Pressable
        onPress={onBack}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel={backLabel}
        style={({ pressed }) => ({
          width: 38,
          height: 38,
          borderRadius: 19,
          alignItems: "center",
          justifyContent: "center",
          opacity: pressed ? 0.55 : 1,
        })}
      >
        <ArrowLeft size={20} strokeWidth={1.75} color={theme.textMuted} />
      </Pressable>

      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>{right}</View>
    </View>
  );
}
