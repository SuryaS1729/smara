import { X } from "lucide-react-native";
import React from "react";
import { Pressable, Text, View } from "react-native";
import type { TodayTargetWord } from "../lib/api";
import { useSmaraTheme } from "../theme";
import { AppBottomSheet } from "./AppBottomSheet";

export function WordPeekSheet({
  visible,
  word,
  onClose,
  onClosed,
  onMarkFuzzy,
}: {
  visible: boolean;
  word: TodayTargetWord | null;
  onClose: () => void;
  onClosed: () => void;
  onMarkFuzzy: () => void;
}) {
  const theme = useSmaraTheme();

  return (
    <AppBottomSheet
      visible={visible && word !== null}
      onClose={onClose}
      onClosed={onClosed}
      accessibilityLabel="Close word definition"
    >
      {word ? (
        <>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "flex-start",
            }}
          >
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text
                style={{
                  fontFamily: theme.serifFont,
                  fontSize: 28,
                  color: theme.text,
                }}
              >
                {word.lemma}
              </Text>
              <Text
                style={{
                  fontFamily: theme.sansRegular,
                  fontSize: 13,
                  color: theme.textMuted,
                }}
              >
                {word.partOfSpeech}
                {word.phonetic ? ` · ${word.phonetic}` : ""} · {word.register}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              style={{
                width: 34,
                height: 34,
                borderRadius: 17,
                backgroundColor: theme.surfaceMuted,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <X size={16} color={theme.textMuted} />
            </Pressable>
          </View>

          <Text
            style={{
              fontFamily: theme.sansRegular,
              fontSize: 15.5,
              lineHeight: 24,
              color: theme.text,
            }}
          >
            {word.definition}
          </Text>

          {word.nuanceNote ? (
            <View
              style={{
                backgroundColor: theme.surfaceMuted,
                borderRadius: 14,
                padding: 14,
                gap: 4,
              }}
            >
              <Text
                style={{
                  fontFamily: theme.sansSemiBold,
                  fontSize: 11,
                  letterSpacing: 0.8,
                  textTransform: "uppercase",
                  color: theme.textMuted,
                }}
              >
                nuance
              </Text>
              <Text
                style={{
                  fontFamily: theme.sansRegular,
                  fontSize: 14,
                  lineHeight: 20,
                  color: theme.text,
                }}
              >
                {word.nuanceNote}
              </Text>
            </View>
          ) : null}

          {word.memory.lastErrorNote ? (
            <View
              style={{
                backgroundColor: theme.warningSoft,
                borderRadius: 14,
                padding: 14,
                gap: 4,
              }}
            >
              <Text
                style={{
                  fontFamily: theme.sansSemiBold,
                  fontSize: 11,
                  letterSpacing: 0.8,
                  textTransform: "uppercase",
                  color: theme.warning,
                }}
              >
                watch out
              </Text>
              <Text
                style={{
                  fontFamily: theme.sansRegular,
                  fontSize: 13.5,
                  lineHeight: 20,
                  color: theme.text,
                }}
              >
                {word.memory.lastErrorNote}
              </Text>
            </View>
          ) : null}

          <View style={{ flexDirection: "row", gap: 10, marginTop: 4 }}>
            <Pressable
              onPress={onMarkFuzzy}
              style={{
                flex: 1,
                backgroundColor: word.markedFuzzy ? theme.warning : theme.surfaceMuted,
                paddingVertical: 13,
                borderRadius: 999,
                alignItems: "center",
              }}
            >
              <Text
                style={{
                  fontFamily: theme.sansMedium,
                  fontSize: 14,
                  color: word.markedFuzzy ? "#FFFFFF" : theme.textMuted,
                }}
              >
                {word.markedFuzzy ? "marked fuzzy ✓" : "still fuzzy"}
              </Text>
            </Pressable>
            <Pressable
              onPress={onClose}
              style={{
                flex: 1,
                backgroundColor: theme.dockBg,
                paddingVertical: 13,
                borderRadius: 999,
                alignItems: "center",
              }}
            >
              <Text
                style={{
                  fontFamily: theme.sansMedium,
                  fontSize: 14,
                  color: "#FFFFFF",
                }}
              >
                got it
              </Text>
            </Pressable>
          </View>
        </>
      ) : null}
    </AppBottomSheet>
  );
}
