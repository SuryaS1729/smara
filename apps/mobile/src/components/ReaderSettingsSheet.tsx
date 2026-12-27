import * as Haptics from "expo-haptics";
import { X } from "lucide-react-native";
import React from "react";
import { Pressable, Switch, Text, View } from "react-native";
import {
  type NarrationRate,
  type ReaderFontFamily,
  type ReaderFontSize,
  useAppearanceStore,
} from "../store/useAppearanceStore";
import { useSmaraTheme } from "../theme";
import { AppBottomSheet } from "./AppBottomSheet";

const FONT_SIZES: Array<{ value: ReaderFontSize; label: string; sampleSize: number }> = [
  { value: "sm", label: "S", sampleSize: 13 },
  { value: "md", label: "M", sampleSize: 15 },
  { value: "lg", label: "L", sampleSize: 17 },
];

const FONT_FAMILIES: Array<{ value: ReaderFontFamily; label: string }> = [
  { value: "sans", label: "sans" },
  { value: "serif", label: "serif" },
];

const NARRATION_RATES: Array<{ value: NarrationRate; label: string }> = [
  { value: 0.85, label: "0.85×" },
  { value: 1.0, label: "1.0×" },
  { value: 1.15, label: "1.15×" },
];

export function ReaderSettingsSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const theme = useSmaraTheme();
  const readerFontSize = useAppearanceStore((s) => s.readerFontSize);
  const setReaderFontSize = useAppearanceStore((s) => s.setReaderFontSize);
  const readerFontFamily = useAppearanceStore((s) => s.readerFontFamily);
  const setReaderFontFamily = useAppearanceStore((s) => s.setReaderFontFamily);
  const stealthHighlights = useAppearanceStore((s) => s.stealthHighlights);
  const setStealthHighlights = useAppearanceStore((s) => s.setStealthHighlights);
  const narrationRate = useAppearanceStore((s) => s.narrationRate);
  const setNarrationRate = useAppearanceStore((s) => s.setNarrationRate);
  const blackAndWhite = useAppearanceStore((s) => s.blackAndWhite);
  const setBlackAndWhite = useAppearanceStore((s) => s.setBlackAndWhite);

  return (
    <AppBottomSheet
      visible={visible}
      onClose={onClose}
      accessibilityLabel="Close reading settings"
    >
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Text
          style={{
            fontFamily: theme.serifFont,
            fontSize: 22,
            color: theme.text,
            letterSpacing: -0.2,
          }}
        >
          reading display
        </Text>
        <Pressable
          onPress={onClose}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Close reading display settings"
          style={({ pressed }) => ({
            width: 34,
            height: 34,
            borderRadius: 17,
            backgroundColor: theme.surfaceMuted,
            alignItems: "center",
            justifyContent: "center",
            opacity: pressed ? 0.72 : 1,
          })}
        >
          <X size={16} color={theme.textMuted} />
        </Pressable>
      </View>

      {/* Text Size */}
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Text
          style={{
            fontFamily: theme.sansRegular,
            fontSize: 14.5,
            color: theme.text,
          }}
        >
          text size
        </Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {FONT_SIZES.map((opt) => {
            const active = readerFontSize === opt.value;
            return (
              <Pressable
                key={opt.value}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setReaderFontSize(opt.value);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={{
                  width: 42,
                  height: 34,
                  borderRadius: 999,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: active ? theme.dockBg : theme.surfaceMuted,
                }}
              >
                <Text
                  style={{
                    fontFamily: theme.sansMedium,
                    fontSize: opt.sampleSize,
                    color: active ? "#FFFFFF" : theme.text,
                  }}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Typeface */}
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Text
          style={{
            fontFamily: theme.sansRegular,
            fontSize: 14.5,
            color: theme.text,
          }}
        >
          typeface
        </Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {FONT_FAMILIES.map((opt) => {
            const active = readerFontFamily === opt.value;
            return (
              <Pressable
                key={opt.value}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setReaderFontFamily(opt.value);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={{
                  paddingHorizontal: 16,
                  height: 34,
                  borderRadius: 999,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: active ? theme.dockBg : theme.surfaceMuted,
                }}
              >
                <Text
                  style={{
                    fontFamily: opt.value === "serif" ? theme.serifBodyRegular : theme.sansMedium,
                    fontSize: opt.value === "serif" ? 15.5 : 13.5,
                    color: active ? "#FFFFFF" : theme.text,
                  }}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Narration Speed */}
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Text
          style={{
            fontFamily: theme.sansRegular,
            fontSize: 14.5,
            color: theme.text,
          }}
        >
          read-aloud pace
        </Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {NARRATION_RATES.map((opt) => {
            const active = narrationRate === opt.value;
            return (
              <Pressable
                key={opt.value}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setNarrationRate(opt.value);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={{
                  paddingHorizontal: 12,
                  height: 34,
                  borderRadius: 999,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: active ? theme.dockBg : theme.surfaceMuted,
                }}
              >
                <Text
                  style={{
                    fontFamily: theme.sansMedium,
                    fontSize: 13,
                    color: active ? "#FFFFFF" : theme.text,
                  }}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View
        style={{
          height: 1,
          backgroundColor: theme.border,
          marginVertical: 2,
        }}
      />

      {/* Stealth / Blind Read */}
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 16,
        }}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Text
            style={{
              fontFamily: theme.sansMedium,
              fontSize: 14.5,
              color: theme.text,
            }}
          >
            blind-read mode
          </Text>
          <Text
            style={{
              fontFamily: theme.sansRegular,
              fontSize: 12.5,
              color: theme.textSubtle,
            }}
          >
            hide highlights to test recall without visual cues
          </Text>
        </View>
        <Switch
          value={stealthHighlights}
          onValueChange={(next) => {
            Haptics.selectionAsync().catch(() => {});
            setStealthHighlights(next);
          }}
          trackColor={{ false: "#E5E5E5", true: theme.dockBg }}
          thumbColor="#FFFFFF"
          ios_backgroundColor="#E5E5E5"
        />
      </View>

      {/* Monochrome */}
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 16,
        }}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Text
            style={{
              fontFamily: theme.sansMedium,
              fontSize: 14.5,
              color: theme.text,
            }}
          >
            black &amp; white ink
          </Text>
          <Text
            style={{
              fontFamily: theme.sansRegular,
              fontSize: 12.5,
              color: theme.textSubtle,
            }}
          >
            monochrome editorial palette
          </Text>
        </View>
        <Switch
          value={blackAndWhite}
          onValueChange={(next) => {
            Haptics.selectionAsync().catch(() => {});
            setBlackAndWhite(next);
          }}
          trackColor={{ false: "#E5E5E5", true: theme.dockBg }}
          thumbColor="#FFFFFF"
          ios_backgroundColor="#E5E5E5"
        />
      </View>
    </AppBottomSheet>
  );
}
