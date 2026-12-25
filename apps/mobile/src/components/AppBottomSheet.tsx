import { ModalBottomSheet } from "@swmansion/react-native-bottom-sheet";
import React, { type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSmaraTheme } from "../theme";

export function AppBottomSheet({
  visible,
  onClose,
  onClosed,
  accessibilityLabel = "Close sheet",
  children,
}: {
  visible: boolean;
  onClose: () => void;
  onClosed?: () => void;
  accessibilityLabel?: string;
  children: ReactNode;
}) {
  const theme = useSmaraTheme();
  const insets = useSafeAreaInsets();

  return (
    <ModalBottomSheet
      index={visible ? 1 : 0}
      detents={[0, "content"]}
      lazy
      animateContentHeight
      settleDuration={280}
      scrimColor="rgba(0, 0, 0, 0.24)"
      scrimAccessibilityLabel={accessibilityLabel}
      surface={<View style={[StyleSheet.absoluteFill, { backgroundColor: theme.surface }]} />}
      surfaceStyle={{
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        shadowColor: "#000000",
        shadowOffset: { width: 0, height: -6 },
        shadowOpacity: 0.1,
        shadowRadius: 18,
        elevation: 14,
      }}
      onCloseRequest={onClose}
      onIndexChange={(nextIndex) => {
        if (nextIndex === 0) {
          onClose();
        }
      }}
      onSettle={(settledIndex) => {
        if (settledIndex === 0) {
          onClosed?.();
        }
      }}
    >
      <View
        style={{
          paddingHorizontal: 24,
          paddingTop: 10,
          paddingBottom: Math.max(insets.bottom, 22) + 8,
          gap: 14,
        }}
      >
        <View style={{ alignItems: "center", paddingBottom: 2 }}>
          <View
            style={{
              width: 36,
              height: 4,
              borderRadius: 2,
              backgroundColor: "#E2E2E2",
            }}
          />
        </View>
        {children}
      </View>
    </ModalBottomSheet>
  );
}
